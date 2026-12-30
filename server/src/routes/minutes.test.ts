import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { FacultyGroupSummaryListResponseSchema, MinutesListResponseSchema } from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { RoomManager } from '../rooms/roomManager.js';
import { InMemoryMinutesStore } from '../services/minutesStore.js';
import { InMemorySessionStore } from '../services/sessionStore.js';
import { assessMixedWhisperTranscript, type SttService } from '../services/stt.js';
import { InMemorySyllabusStore } from '../services/syllabusStore.js';
import { InMemoryUserStore } from '../services/userStore.js';

function createTestEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
    FACULTY_INVITE_CODE: 'FAC-TEST-2026',
  });
}

async function registerAndGetCsrf(
  app: ReturnType<typeof createApp>,
  input: {
    email: string;
    password?: string;
    role?: 'student' | 'faculty';
    facultyInviteCode?: string;
    name?: string;
  },
) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf').expect(200);
  const csrfToken = csrfRes.body.csrfToken as string;

  const regRes = await agent
    .post('/api/auth/register')
    .set('x-csrf-token', csrfToken)
    .send({
      email: input.email,
      password: input.password ?? 'StrongPass123!',
      role: input.role ?? 'student',
      ...(input.facultyInviteCode ? { facultyInviteCode: input.facultyInviteCode } : {}),
      name: input.name ?? 'Test User',
      college: 'Anna University Test',
      department: 'ECE',
      semester: 1,
      schoolMedium: 'tamil',
      consents: {
        isAdultConfirmed: true,
        audioProcessing: true,
        analytics: true,
        transparencyAcknowledged: true,
      },
    })
    .expect(201);

  return {
    agent,
    csrfToken,
    userId: regRes.body.user.id as string,
  };
}

describe('Phase 2 — Minutes Box API, Whisper Reliability & DPDP', () => {
  it('filters silence/loop hallucinations and flags mixed Tamil+English reliability', () => {
    const clean = assessMixedWhisperTranscript({
      segments: [
        { text: 'Voltage is directly proportional to current.', avg_logprob: -0.2, no_speech_prob: 0.05 },
      ],
    });
    expect(clean.reliability).toBe('ok');
    expect(clean.reliabilityNote).toBeNull();
    expect(clean.discardedHallucinationSegments).toBe(0);

    const mixed = assessMixedWhisperTranscript({
      segments: [
        { text: 'Thank you for watching', avg_logprob: -1.1, no_speech_prob: 0.8 },
        { text: 'ohm law ohm law ohm law ohm law ohm law ohm law', avg_logprob: -0.3, no_speech_prob: 0.1 },
        { text: 'மின்னழுத்தம் increases current also increases.', avg_logprob: -0.3, no_speech_prob: 0.05 },
      ],
    });
    expect(mixed.discardedHallucinationSegments).toBe(2);
    expect(mixed.reliability).toBe('mixed_uncertain');
    expect(mixed.text).toContain('மின்னழுத்தம்');
    expect(mixed.text).not.toMatch(/thank you for watching/i);

    const quiet = assessMixedWhisperTranscript({
      segments: [{ text: '...', avg_logprob: -1.2, no_speech_prob: 0.92 }],
    });
    expect(quiet.text).toBe('');
    expect(quiet.reliability).toBe('low');
    expect(quiet.reliabilityNote).toMatch(/unreliable/i);

    // Short genuine Tanglish phrase (7 words) must NOT be discarded by the loop filter
    const shortTanglish = assessMixedWhisperTranscript({
      segments: [
        { text: 'yes sir ohm law okay okay okay', avg_logprob: -0.25, no_speech_prob: 0.05 },
      ],
    });
    expect(shortTanglish.discardedHallucinationSegments).toBe(0);
    expect(shortTanglish.text).toContain('ohm law');
  });

  it('rejects chunks without unanimous consent and discards mid-flight transcripts on Stop', async () => {
    const appEnv = createTestEnv();
    const userStore = new InMemoryUserStore();
    const sessionStore = new InMemorySessionStore();
    const syllabusStore = new InMemorySyllabusStore();
    const minutesStore = new InMemoryMinutesStore();
    const roomManager = new RoomManager({ appEnv, userStore, sessionStore });

    let stopDuringStt: (() => void) | null = null;
    const mockStt: SttService = {
      mode: 'mock',
      async transcribeEnglish() {
        throw new Error('unused');
      },
      async transcribeTamil() {
        throw new Error('unused');
      },
      async transcribeMixed() {
        if (stopDuringStt) {
          stopDuringStt();
          stopDuringStt = null;
        }
        return {
          text: 'Mid-flight text that must be discarded if stopped.',
          reliability: 'ok',
          reliabilityNote: null,
          discardedHallucinationSegments: 0,
          provider: 'mock',
          mode: 'mock',
          demoLabel: 'Demo response',
          audioDiscarded: true,
        };
      },
    };

    const app = createApp(appEnv, {
      userStore,
      sessionStore,
      syllabusStore,
      minutesStore,
      roomManager,
      sttService: mockStt,
    });

    const s1 = await registerAndGetCsrf(app, { email: 'm1@edu.in', name: 'Student One' });
    const s2 = await registerAndGetCsrf(app, { email: 'm2@edu.in', name: 'Student Two' });

    const createRoom = await s1.agent
      .post('/api/rooms/private')
      .set('x-csrf-token', s1.csrfToken)
      .send({ subjectCode: 'EE3251', unitId: 'ee3251-u1', level: 1 })
      .expect(201);
    const { roomId, joinCode } = createRoom.body as { roomId: string; joinCode: string };

    await s2.agent
      .post('/api/rooms/private/join')
      .set('x-csrf-token', s2.csrfToken)
      .send({ joinCode })
      .expect(200);

    // Without CSRF -> 403
    await s1.agent
      .post(`/api/minutes/rooms/${roomId}/chunk`)
      .attach('audio', Buffer.from('fake-audio'), { filename: 'c.webm', contentType: 'audio/webm' })
      .expect(403);

    // Without unanimous consent -> 409
    roomManager.setMinutesConsent(roomId, s1.userId, true);
    const noConsent = await s1.agent
      .post(`/api/minutes/rooms/${roomId}/chunk`)
      .set('x-csrf-token', s1.csrfToken)
      .attach('audio', Buffer.from('fake-audio'), { filename: 'c.webm', contentType: 'audio/webm' })
      .expect(409);
    expect(noConsent.body.error.code).toBe('CONSENT_REQUIRED');

    // Grant unanimous consent -> accepted with audioDiscarded: true
    roomManager.setMinutesConsent(roomId, s2.userId, true);
    const okRes = await s1.agent
      .post(`/api/minutes/rooms/${roomId}/chunk`)
      .set('x-csrf-token', s1.csrfToken)
      .attach('audio', Buffer.from('fake-audio'), { filename: 'c.webm', contentType: 'audio/webm' })
      .expect(201);
    expect(okRes.body.accepted).toBe(true);
    expect(okRes.body.audioDiscarded).toBe(true);
    expect(roomManager.getMinutesState(roomId)!.chunkCount).toBe(1);

    // Mid-flight Stop -> transcript MUST be discarded, chunkCount stays 1
    stopDuringStt = () => {
      roomManager.stopMinutes(roomId, s2.userId);
    };
    const midFlight = await s1.agent
      .post(`/api/minutes/rooms/${roomId}/chunk`)
      .set('x-csrf-token', s1.csrfToken)
      .attach('audio', Buffer.from('fake-audio-2'), { filename: 'c2.webm', contentType: 'audio/webm' })
      .expect(409);
    expect(midFlight.body.error.code).toBe('CONSENT_REQUIRED');
    expect(roomManager.getMinutesState(roomId)!.chunkCount).toBe(1);
  });

  it('enforces scheduledSessionId validation, faculty anonymity floor >= 3, owner-only CRUD, and DPDP export/delete isolation', async () => {
    const appEnv = createTestEnv();
    const userStore = new InMemoryUserStore();
    const sessionStore = new InMemorySessionStore();
    const syllabusStore = new InMemorySyllabusStore();
    const minutesStore = new InMemoryMinutesStore();
    const roomManager = new RoomManager({ appEnv, userStore, sessionStore });

    const app = createApp(appEnv, {
      userStore,
      sessionStore,
      syllabusStore,
      minutesStore,
      roomManager,
    });

    const fac = await registerAndGetCsrf(app, {
      email: 'prof@edu.in',
      role: 'faculty',
      facultyInviteCode: 'FAC-TEST-2026',
      name: 'Prof. Devi',
    });
    const st1 = await registerAndGetCsrf(app, { email: 'd1@edu.in', name: 'Student A' });
    const st2 = await registerAndGetCsrf(app, { email: 'd2@edu.in', name: 'Student B' });

    const sched = await syllabusStore.addScheduledSession({
      title: 'Week 1 Network TalkRoom',
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      startsAt: new Date(Date.now() + 3600_000).toISOString(),
      durationMinutes: 30,
      hostLabel: 'Prof. Devi',
    });

    // Student cannot spoof scheduledSessionId link
    await st1.agent
      .post('/api/rooms/private')
      .set('x-csrf-token', st1.csrfToken)
      .send({
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        level: 1,
        scheduledSessionId: sched.id,
      })
      .expect(403);

    // Faculty with unknown scheduledSessionId -> 400
    await fac.agent
      .post('/api/rooms/private')
      .set('x-csrf-token', fac.csrfToken)
      .send({
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        level: 1,
        scheduledSessionId: 'sched_does_not_exist',
      })
      .expect(400);

    // Faculty creates valid TalkRoom with 3 consented participants
    const roomRes = await fac.agent
      .post('/api/rooms/private')
      .set('x-csrf-token', fac.csrfToken)
      .send({
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        level: 1,
        scheduledSessionId: sched.id,
      })
      .expect(201);
    const { roomId, joinCode } = roomRes.body as { roomId: string; joinCode: string };

    await st1.agent
      .post('/api/rooms/private/join')
      .set('x-csrf-token', st1.csrfToken)
      .send({ joinCode })
      .expect(200);
    await st2.agent
      .post('/api/rooms/private/join')
      .set('x-csrf-token', st2.csrfToken)
      .send({ joinCode })
      .expect(200);

    roomManager.setMinutesConsent(roomId, fac.userId, true);
    roomManager.setMinutesConsent(roomId, st1.userId, true);
    roomManager.setMinutesConsent(roomId, st2.userId, true);

    await st1.agent
      .post(`/api/minutes/rooms/${roomId}/chunk`)
      .set('x-csrf-token', st1.csrfToken)
      .attach('audio', Buffer.from('fake-audio'), { filename: 'c.webm', contentType: 'audio/webm' })
      .expect(201);

    // Finalize (idempotent even if called twice)
    const fin1 = await st1.agent
      .post(`/api/minutes/rooms/${roomId}/finalize`)
      .set('x-csrf-token', st1.csrfToken)
      .expect(201);
    expect(fin1.body.facultySummaryCreated).toBe(true);
    expect(fin1.body.summary.demoLabel).toBe('Demo response');

    const fin2 = await st2.agent
      .post(`/api/minutes/rooms/${roomId}/finalize`)
      .set('x-csrf-token', st2.csrfToken)
      .expect(200);
    expect(fin2.body.alreadyFinalized).toBe(true);

    const st1SummaryId = fin1.body.summary.id as string;
    const st2SummaryId = fin2.body.summary.id as string;
    expect(st1SummaryId).not.toBe(st2SummaryId);

    // Owner-only isolation
    await st1.agent.get(`/api/minutes/${st2SummaryId}`).expect(404);
    await st1.agent
      .delete(`/api/minutes/${st2SummaryId}`)
      .set('x-csrf-token', st1.csrfToken)
      .expect(404);

    // Student cannot read faculty group summaries
    await st1.agent.get('/api/minutes/faculty-group').expect(403);

    // Faculty gets strictly aggregate zero-PII/zero-ranking summary
    const groupRes = await fac.agent.get('/api/minutes/faculty-group').expect(200);
    const parsedGroup = FacultyGroupSummaryListResponseSchema.parse(groupRes.body);
    expect(parsedGroup.items).toHaveLength(1);
    expect(parsedGroup.items[0]!.participantCount).toBe(3);
    const groupJson = JSON.stringify(parsedGroup);
    expect(groupJson).not.toContain('d1@edu.in');
    expect(groupJson).not.toContain(st1.userId);
    expect(groupJson).not.toContain('Student A');

    // DPDP export includes ONLY own summary
    const exportRes = await st1.agent.get('/api/auth/export-data').expect(200);
    expect(exportRes.body.minutesSummaries).toHaveLength(1);
    expect(exportRes.body.minutesSummaries[0].id).toBe(st1SummaryId);

    // DPDP delete for st1 deletes st1's summary while st2 keeps theirs
    await st1.agent
      .delete('/api/auth/me')
      .set('x-csrf-token', st1.csrfToken)
      .send({ password: 'StrongPass123!' })
      .expect(200);

    const st2List = await st2.agent.get('/api/minutes').expect(200);
    const parsedSt2List = MinutesListResponseSchema.parse(st2List.body);
    expect(parsedSt2List.items).toHaveLength(1);
    expect(parsedSt2List.items[0]!.id).toBe(st2SummaryId);
    // Ensure zero raw audio fields remain in saved summaries
    expect(JSON.stringify(parsedSt2List)).not.toMatch(/audioBuffer|base64|data:audio/i);

    // Verify anonymity floor skips FacultyGroupSummary when only 2 consented participants join
    const smallRoomRes = await fac.agent
      .post('/api/rooms/private')
      .set('x-csrf-token', fac.csrfToken)
      .send({
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        level: 1,
        scheduledSessionId: sched.id,
      })
      .expect(201);
    await st2.agent
      .post('/api/rooms/private/join')
      .set('x-csrf-token', st2.csrfToken)
      .send({ joinCode: smallRoomRes.body.joinCode })
      .expect(200);
    roomManager.setMinutesConsent(smallRoomRes.body.roomId, fac.userId, true);
    roomManager.setMinutesConsent(smallRoomRes.body.roomId, st2.userId, true);
    await st2.agent
      .post(`/api/minutes/rooms/${smallRoomRes.body.roomId}/chunk`)
      .set('x-csrf-token', st2.csrfToken)
      .attach('audio', Buffer.from('small-audio'), { filename: 's.webm', contentType: 'audio/webm' })
      .expect(201);
    const smallFin = await st2.agent
      .post(`/api/minutes/rooms/${smallRoomRes.body.roomId}/finalize`)
      .set('x-csrf-token', st2.csrfToken)
      .expect(201);
    expect(smallFin.body.facultySummaryCreated).toBe(false);
  });

  it('returns 202 room_still_active for an early leaver while active and lets them finalize once ended', async () => {
    const appEnv = createTestEnv();
    const userStore = new InMemoryUserStore();
    const sessionStore = new InMemorySessionStore();
    const syllabusStore = new InMemorySyllabusStore();
    const minutesStore = new InMemoryMinutesStore();
    const roomManager = new RoomManager({ appEnv, userStore, sessionStore });

    const app = createApp(appEnv, {
      userStore,
      sessionStore,
      syllabusStore,
      minutesStore,
      roomManager,
    });

    const p1 = await registerAndGetCsrf(app, { email: 'e1@edu.in', name: 'Early One' });
    const p2 = await registerAndGetCsrf(app, { email: 'e2@edu.in', name: 'Early Two' });
    const p3 = await registerAndGetCsrf(app, { email: 'e3@edu.in', name: 'Early Three' });

    const createRes = await p1.agent
      .post('/api/rooms/private')
      .set('x-csrf-token', p1.csrfToken)
      .send({ subjectCode: 'EE3251', unitId: 'ee3251-u1', level: 1 })
      .expect(201);
    const { roomId, joinCode } = createRes.body as { roomId: string; joinCode: string };

    await p2.agent
      .post('/api/rooms/private/join')
      .set('x-csrf-token', p2.csrfToken)
      .send({ joinCode })
      .expect(200);
    await p3.agent
      .post('/api/rooms/private/join')
      .set('x-csrf-token', p3.csrfToken)
      .send({ joinCode })
      .expect(200);

    roomManager.setMinutesConsent(roomId, p1.userId, true);
    roomManager.setMinutesConsent(roomId, p2.userId, true);
    roomManager.setMinutesConsent(roomId, p3.userId, true);

    await p1.agent
      .post(`/api/minutes/rooms/${roomId}/chunk`)
      .set('x-csrf-token', p1.csrfToken)
      .attach('audio', Buffer.from('early-audio'), { filename: 'e.webm', contentType: 'audio/webm' })
      .expect(201);

    // p3 leaves permanently while p1 and p2 remain active in the circle
    await roomManager.handlePermanentLeave(roomId, p3.userId);

    const earlyPending = await p3.agent
      .post(`/api/minutes/rooms/${roomId}/finalize`)
      .set('x-csrf-token', p3.csrfToken)
      .expect(202);
    expect(earlyPending.body.status).toBe('room_still_active');

    // Once p2 also leaves, room ends automatically — p3 can now finalize cleanly
    await roomManager.handlePermanentLeave(roomId, p2.userId);

    const afterEnd = await p3.agent
      .post(`/api/minutes/rooms/${roomId}/finalize`)
      .set('x-csrf-token', p3.csrfToken)
      .expect(201);
    expect(afterEnd.body.summary).not.toBeNull();
    expect(afterEnd.body.summary.sessionId).toBe(roomId);
  });
});
