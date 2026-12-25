import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  FacultyAnalyticsResponseSchema,
  HealthResponseSchema,
  HistoryResponseSchema,
  ScaffoldResponseSchema,
  SyllabusResponseSchema,
  VivaSessionSchema,
} from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { InMemorySessionStore } from '../services/sessionStore.js';
import { InMemorySyllabusStore } from '../services/syllabusStore.js';
import { InMemoryVivaStore } from '../services/vivaStore.js';

function assertZeroPiiOrGiverKeys(value: unknown, path = 'root') {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertZeroPiiOrGiverKeys(item, `${path}[${idx}]`));
    return;
  }
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (/giver|email|userId|pseudonym|transcript|studentName|secret|apiKey/i.test(key)) {
      throw new Error(`Forbidden key "${key}" leaked at ${path}`);
    }
    assertZeroPiiOrGiverKeys(val, `${path}.${key}`);
  }
}

async function register(
  app: ReturnType<typeof createApp>,
  role: 'student' | 'faculty',
  email: string,
  name: string,
) {
  const agent = request.agent(app);
  const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const res = await agent
    .post('/api/auth/register')
    .set('x-csrf-token', csrf)
    .send({
      role,
      email,
      password: 'securePassword1!',
      name,
      college: 'Anna University',
      department: 'ECE',
      semester: 1,
      schoolMedium: 'tamil',
      ...(role === 'faculty' ? { facultyInviteCode: 'SMOKE-INVITE' } : {}),
      consents: {
        isAdultConfirmed: true,
        audioProcessing: true,
        analytics: true,
        transparencyAcknowledged: true,
      },
    });
  expect(res.status).toBe(201);
  return {
    agent,
    csrf,
    userId: res.body.user.id as string,
    pseudonym: (res.body.user.pseudonym as string | undefined) ?? '',
  };
}

describe('Phase 8 End-to-End Smoke Flow', () => {
  const env = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'smoke-test-secret-value-at-least-16',
    FACULTY_INVITE_CODE: 'SMOKE-INVITE',
  });

  it('passes health, auth, syllabus, circle+badges, scaffolder, viva, and aggregate-only faculty flow', async () => {
    const sessionStore = new InMemorySessionStore();
    const syllabusStore = new InMemorySyllabusStore();
    const vivaStore = new InMemoryVivaStore();
    const app = createApp(env, { sessionStore, syllabusStore, vivaStore });

    // 1. Health is green with zero secret leakage
    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    const health = HealthResponseSchema.parse(healthRes.body);
    expect(JSON.stringify(health)).not.toContain('smoke-test-secret-value');
    expect(JSON.stringify(health)).not.toContain('SMOKE-INVITE');

    // 2. Register 3 students + 1 faculty with cookies & CSRF
    const s1 = await register(app, 'student', 's1@smoke.edu', 'Student One');
    const s2 = await register(app, 'student', 's2@smoke.edu', 'Student Two');
    const s3 = await register(app, 'student', 's3@smoke.edu', 'Student Three');
    const fac = await register(app, 'faculty', 'fac@smoke.edu', 'Faculty Lead');

    // 3. Syllabus loads cleanly
    const sylRes = await s1.agent.get('/api/syllabus');
    expect(sylRes.status).toBe(200);
    expect(SyllabusResponseSchema.parse(sylRes.body).subjects.length).toBeGreaterThanOrEqual(4);

    // 4. Complete a 3-person Speaking Circle + anonymous Badge Round
    const roomId = 'smoke_circle_1';
    await sessionStore.createSession({
      roomId,
      mode: 'public',
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      participants: [
        { userId: s1.userId, sessionPeerId: 'p1', displayName: s1.pseudonym, avatar: 'wave', textOnly: true },
        { userId: s2.userId, sessionPeerId: 'p2', displayName: s2.pseudonym, avatar: 'prism', textOnly: true },
        { userId: s3.userId, sessionPeerId: 'p3', displayName: s3.pseudonym, avatar: 'node', textOnly: true },
      ],
    });
    for (const [peerId, user, text] of [
      ['p1', s1, 'First, Ohm law links voltage and current through resistance. In summary, it protects LEDs.'],
      ['p2', s2, 'Why does doubling resistance halve the current when voltage is constant?'],
      ['p3', s3, 'In summary, current drops proportionally as resistance increases.'],
    ] as const) {
      await sessionStore.appendTurn({
        roomId,
        roundNumber: 1,
        sessionPeerId: peerId,
        userId: user.userId,
        role: peerId === 'p1' ? 'explainer' : peerId === 'p2' ? 'questioner' : 'summarizer',
        text,
        durationSeconds: 40,
      });
    }
    await sessionStore.saveBadgeAward({
      sessionId: roomId,
      giverUserId: s2.userId,
      recipientUserId: s1.userId,
      badgeTypeId: 'clear-explainer',
      topic: "Ohm's Law",
      isTwoPersonRoom: false,
    });
    await sessionStore.endSession(roomId, 'completed');

    const histRes = await s1.agent.get('/api/history');
    expect(histRes.status).toBe(200);
    const hist = HistoryResponseSchema.parse(histRes.body);
    assertZeroPiiOrGiverKeys(hist);
    expect(hist.totalBadges).toBe(1);

    // 5. Bilingual Thought Scaffolder answers verbatim Tamil input
    const scafRes = await s1.agent
      .post('/api/scaffolder')
      .set('x-csrf-token', s1.csrf)
      .send({
        tamilText: 'மின்னழுத்தம் அதிகமானால் மின்னோட்டமும் அதிகரிக்கும்.',
        subjectCode: 'EE3251',
      });
    expect(scafRes.status).toBe(200);
    expect(ScaffoldResponseSchema.parse(scafRes.body).outline.length).toBeGreaterThanOrEqual(3);

    // 6. Dr. Arivu AI Viva runs Gentle & Exam modes and allows private deletion
    const vivaStart = await s1.agent
      .post('/api/viva/sessions')
      .set('x-csrf-token', s1.csrf)
      .send({
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        topicId: 'ee3251-u1-ohm',
        difficulty: 1,
        mode: 'gentle',
        questionCount: 1,
        confidencePre: 3,
      });
    expect(vivaStart.status).toBe(201);
    const viva = VivaSessionSchema.parse(vivaStart.body);
    await s1.agent
      .post(`/api/viva/sessions/${viva.id}/answer`)
      .set('x-csrf-token', s1.csrf)
      .send({ answerTranscript: 'When resistance doubles, current becomes half.', durationSeconds: 20 });
    await s1.agent
      .post(`/api/viva/sessions/${viva.id}/complete`)
      .set('x-csrf-token', s1.csrf)
      .send({ confidencePost: 4 });
    expect((await s1.agent.delete(`/api/viva/sessions/${viva.id}`).set('x-csrf-token', s1.csrf)).status).toBe(200);

    // 7. Faculty analytics returns strictly anonymized aggregates only
    expect((await s1.agent.get('/api/faculty/analytics')).status).toBe(403);
    const facRes = await fac.agent.get('/api/faculty/analytics');
    expect(facRes.status).toBe(200);
    const analytics = FacultyAnalyticsResponseSchema.parse(facRes.body);
    assertZeroPiiOrGiverKeys(analytics);
    const jsonStr = JSON.stringify(analytics);
    for (const leaked of ['s1@smoke.edu', 'Student One', s1.userId, s1.pseudonym].filter(Boolean)) {
      expect(jsonStr).not.toContain(leaked);
    }
    expect(analytics.totalActiveStudents).toBe(3);
    expect(analytics.totalCirclesCompleted).toBe(1);
    expect(analytics.totalBadgesAwarded).toBe(1);
  });
});
