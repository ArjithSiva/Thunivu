import { describe, expect, it } from 'vitest';
import {
  FacultyGroupSummaryPublicSchema,
  MINUTES_MAX_CHUNKS_PER_PARTICIPANT,
  MINUTES_RETENTION_DAYS,
  MinutesSummaryPublicSchema,
} from '@thunivu/shared';
import { parseEnv } from '../config/env.js';
import { InMemoryMinutesStore } from '../services/minutesStore.js';
import { InMemorySessionStore } from '../services/sessionStore.js';
import { InMemoryUserStore } from '../services/userStore.js';
import { RoomManager, type EphemeralMinutesChunk } from './roomManager.js';

async function createUser(userStore: InMemoryUserStore, email: string, pseudonym: string) {
  return userStore.create({
    email,
    passwordHash: 'hash',
    role: 'student',
    verifyTokenHash: null,
    profile: {
      name: pseudonym,
      college: 'Test College',
      department: 'ECE',
      semester: 1,
      schoolMedium: 'tamil',
      displayMode: 'pseudonym',
      enrolledSubjects: ['EE3251'],
    },
    pseudonym,
    avatar: 'circuit',
    consents: {
      isAdultConfirmed: true,
      audioProcessing: true,
      analytics: true,
      transparencyAcknowledged: true,
      updatedAt: new Date().toISOString(),
    },
  });
}

function makeChunk(speakerPeerId: string, text = 'Sample phrase'): EphemeralMinutesChunk {
  return {
    chunkId: `chk_${Math.random().toString(36).slice(2)}`,
    speakerPeerId,
    text,
    reliability: 'ok',
    reliabilityNote: null,
    durationSeconds: 10,
    createdAt: Date.now(),
  };
}

function setupManager(minutesIdlePurgeMs = 5000) {
  const appEnv = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
  });
  const userStore = new InMemoryUserStore();
  const sessionStore = new InMemorySessionStore();
  const roomManager = new RoomManager({
    appEnv,
    userStore,
    sessionStore,
    minutesIdlePurgeMs,
  });
  return { userStore, sessionStore, roomManager };
}

describe('Phase 1 — Minutes Box Consent, Privacy & Store', () => {
  it('stays off by default, requires unanimous consent, and strips PII from MINUTES_STATE', async () => {
    const { userStore, roomManager } = setupManager();
    const u1 = await createUser(userStore, 'a@edu.in', 'AlphaPeer');
    const u2 = await createUser(userStore, 'b@edu.in', 'BetaPeer');
    const u3 = await createUser(userStore, 'c@edu.in', 'GammaPeer');

    const { roomId, joinCode } = await roomManager.createPrivateRoom({
      userId: u1.id,
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      textOnly: false,
      useRealName: false,
      scheduledSessionId: 'sched_101',
    });
    await roomManager.joinPrivateRoom({ userId: u2.id, joinCode, textOnly: false, useRealName: false });
    await roomManager.joinPrivateRoom({ userId: u3.id, joinCode, textOnly: false, useRealName: false });

    const initial = roomManager.getMinutesState(roomId)!;
    expect(initial.status).toBe('off');
    expect(initial.consentedCount).toBe(0);
    expect(initial.totalHumans).toBe(3);
    expect(roomManager.canAcceptMinutesChunk(roomId, u1.id).ok).toBe(false);

    // 2/3 consent is NOT enough
    roomManager.setMinutesConsent(roomId, u1.id, true);
    const twoOfThree = roomManager.setMinutesConsent(roomId, u2.id, true)!;
    expect(twoOfThree.status).toBe('awaiting_consent');
    expect(twoOfThree.consentedCount).toBe(2);
    expect(roomManager.canAcceptMinutesChunk(roomId, u1.id).ok).toBe(false);

    // 3/3 consent activates Minutes Box
    const threeOfThree = roomManager.setMinutesConsent(roomId, u3.id, true)!;
    expect(threeOfThree.status).toBe('active');
    expect(threeOfThree.consentedCount).toBe(3);
    expect(roomManager.canAcceptMinutesChunk(roomId, u1.id).ok).toBe(true);

    const serialized = JSON.stringify(threeOfThree);
    expect(serialized).not.toContain(u1.id);
    expect(serialized).not.toContain('a@edu.in');
  });

  it('halts new capture immediately when anyone stops, keeping prior consented chunks', async () => {
    const { userStore, roomManager } = setupManager();
    const u1 = await createUser(userStore, 's1@edu.in', 'SparkOne');
    const u2 = await createUser(userStore, 's2@edu.in', 'SparkTwo');

    const { roomId, joinCode, sessionPeerId } = await roomManager.createPrivateRoom({
      userId: u1.id,
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      textOnly: false,
      useRealName: false,
    });
    await roomManager.joinPrivateRoom({ userId: u2.id, joinCode, textOnly: false, useRealName: false });

    roomManager.setMinutesConsent(roomId, u1.id, true);
    roomManager.setMinutesConsent(roomId, u2.id, true);

    const rec = roomManager.recordMinutesChunk(roomId, makeChunk(sessionPeerId, 'Ohm law'));
    expect(rec.ok).toBe(true);

    const stopped = roomManager.stopMinutes(roomId, u2.id)!;
    expect(stopped.status).toBe('stopped');
    expect(stopped.stopBehavior).toBe('halt_new_keep_prior');
    expect(stopped.hasPriorChunks).toBe(true);
    expect(stopped.chunkCount).toBe(1);
    expect(stopped.stoppedByDisplayName).toBe('SparkTwo');

    // New chunk rejected immediately after stop
    expect(roomManager.canAcceptMinutesChunk(roomId, u1.id).ok).toBe(false);
    expect(roomManager.recordMinutesChunk(roomId, makeChunk(sessionPeerId, 'Late')).ok).toBe(false);
  });

  it('auto-pauses on late join and enforces per-room chunk cap', async () => {
    const { userStore, roomManager } = setupManager();
    const u1 = await createUser(userStore, 'j1@edu.in', 'JoinOne');
    const u2 = await createUser(userStore, 'j2@edu.in', 'JoinTwo');
    const u3 = await createUser(userStore, 'j3@edu.in', 'JoinThree');

    const { roomId, joinCode, sessionPeerId } = await roomManager.createPrivateRoom({
      userId: u1.id,
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      textOnly: false,
      useRealName: false,
    });
    await roomManager.joinPrivateRoom({ userId: u2.id, joinCode, textOnly: false, useRealName: false });
    roomManager.setMinutesConsent(roomId, u1.id, true);
    roomManager.setMinutesConsent(roomId, u2.id, true);

    // Late join auto-pauses AND clears live consent for every participant
    await roomManager.joinPrivateRoom({ userId: u3.id, joinCode, textOnly: false, useRealName: false });
    const paused = roomManager.getMinutesState(roomId)!;
    expect(paused.status).toBe('paused');
    expect(paused.consentedCount).toBe(0);
    expect(paused.pauseReason).toMatch(/new participant/i);
    expect(roomManager.canAcceptMinutesChunk(roomId, u1.id).ok).toBe(false);

    // Prior consented participants remain eligible for their summary
    expect(roomManager.hasMinutesConsentHistory(roomId, u1.id)).toBe(true);
    expect(roomManager.hasMinutesConsentHistory(roomId, u2.id)).toBe(true);

    // Only the new joiner opting in is NOT enough — all 3 must re-consent
    expect(roomManager.setMinutesConsent(roomId, u3.id, true)!.status).toBe('awaiting_consent');
    expect(roomManager.setMinutesConsent(roomId, u1.id, true)!.status).toBe('awaiting_consent');
    expect(roomManager.setMinutesConsent(roomId, u2.id, true)!.status).toBe('active');

    // Enforce MINUTES_MAX_CHUNKS_PER_PARTICIPANT (40 chunks per peer, 160 room total)
    for (let i = 0; i < MINUTES_MAX_CHUNKS_PER_PARTICIPANT; i += 1) {
      expect(roomManager.recordMinutesChunk(roomId, makeChunk(sessionPeerId)).ok).toBe(true);
    }
    const overCap = roomManager.recordMinutesChunk(roomId, makeChunk(sessionPeerId));
    expect(overCap.ok).toBe(false);
    if (!overCap.ok) {
      expect(overCap.code).toBe('PARTICIPANT_CHUNK_CAP_REACHED');
    }
  });

  it('claims finalize idempotently, purges RAM on completion, and auto-purges on idle timer', async () => {
    const { userStore, roomManager } = setupManager(40);
    const u1 = await createUser(userStore, 'f1@edu.in', 'FinOne');
    const u2 = await createUser(userStore, 'f2@edu.in', 'FinTwo');

    const { roomId, joinCode, sessionPeerId } = await roomManager.createPrivateRoom({
      userId: u1.id,
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      textOnly: false,
      useRealName: false,
    });
    await roomManager.joinPrivateRoom({ userId: u2.id, joinCode, textOnly: false, useRealName: false });
    roomManager.setMinutesConsent(roomId, u1.id, true);
    roomManager.setMinutesConsent(roomId, u2.id, true);
    roomManager.recordMinutesChunk(roomId, makeChunk(sessionPeerId));

    const firstClaim = roomManager.claimMinutesFinalize(roomId);
    expect(firstClaim.claimed).toBe(true);

    // Concurrent second finalize is rejected
    const secondClaim = roomManager.claimMinutesFinalize(roomId);
    expect(secondClaim.claimed).toBe(false);
    if (!secondClaim.claimed) expect(secondClaim.reason).toBe('in_progress');

    roomManager.completeMinutesFinalize(roomId);
    expect(roomManager.getMinutesState(roomId)!.chunkCount).toBe(0);

    const thirdClaim = roomManager.claimMinutesFinalize(roomId);
    expect(thirdClaim.claimed).toBe(false);
    if (!thirdClaim.claimed) expect(thirdClaim.reason).toBe('already_finalized');

    // Idle auto-purge on a second room where finalize never runs
    const r2 = await roomManager.createPrivateRoom({
      userId: u1.id,
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      textOnly: false,
      useRealName: false,
    });
    await roomManager.joinPrivateRoom({
      userId: u2.id,
      joinCode: r2.joinCode,
      textOnly: false,
      useRealName: false,
    });
    roomManager.setMinutesConsent(r2.roomId, u1.id, true);
    roomManager.setMinutesConsent(r2.roomId, u2.id, true);
    roomManager.recordMinutesChunk(r2.roomId, makeChunk(r2.sessionPeerId));
    roomManager.stopMinutes(r2.roomId, u1.id);

    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(roomManager.getMinutesState(r2.roomId)!.chunkCount).toBe(0);
  });

  it('keeps independent per-user copies, enforces 90-day TTL, and strips scores/PII from schemas', async () => {
    const store = new InMemoryMinutesStore();
    const base = {
      sessionId: 'room_abc',
      subjectCode: 'EE3251' as const,
      unitId: 'ee3251-u1',
      topic: "Ohm's Law",
      scheduledSessionId: 'sched_9',
      topicsDiscussed: ['Voltage-current relation'],
      usefulPhrases: ['In this circuit, current increases with voltage.'],
      newWords: [{ term: 'resistance', tamilHint: 'மின்தடை', context: 'Opposes current' }],
      nextPracticeStep: 'Explain one resistor example in two short sentences.',
      transcriptReliability: 'ok' as const,
      reliabilityNote: null,
      isPartial: false,
      chunkCount: 3,
      mode: 'mock' as const,
      demoLabel: 'Demo response',
    };

    const copyA = await store.createSummaryForUser({ ...base, ownerUserId: 'user_a' });
    const copyB = await store.createSummaryForUser({ ...base, ownerUserId: 'user_b' });

    expect(copyA.id).not.toBe(copyB.id);
    const days =
      (Date.parse(copyA.expiresAt) - Date.parse(copyA.createdAt)) / (24 * 60 * 60 * 1000);
    expect(Math.round(days)).toBe(MINUTES_RETENTION_DAYS);

    // Deleting user A's copy never affects user B's copy
    expect(await store.deleteSummaryForUser(copyA.id, 'user_a')).toBe(true);
    expect(await store.getSummaryForUser(copyA.id, 'user_a')).toBeNull();
    expect(await store.getSummaryForUser(copyB.id, 'user_b')).not.toBeNull();

    // Owner isolation
    expect(await store.deleteSummaryForUser(copyB.id, 'user_a')).toBe(false);
    expect(await store.getSummaryForUser(copyB.id, 'user_b')).not.toBeNull();

    // DPDP bulk delete for user B
    expect(await store.deleteAllForUser('user_b')).toBe(1);
    expect(await store.listSummariesForUser('user_b')).toHaveLength(0);

    // Reject extra score/ranking keys via .strict()
    expect(() =>
      MinutesSummaryPublicSchema.parse({ ...copyA, score: 5, ranking: 1 }),
    ).toThrow();

    // Faculty group summary schema strictly excludes PII and rankings
    const group = await store.saveFacultyGroupSummary({
      sessionId: 'room_abc',
      scheduledSessionId: 'sched_9',
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      topic: "Ohm's Law",
      participantCount: 3,
      topicsDiscussed: ['Voltage-current relation'],
      commonUsefulPhrases: ['Current flows when voltage is applied.'],
      sharedNewWords: [{ term: 'impedance', tamilHint: 'மின்னெதிர்ப்பு', context: 'AC opposition' }],
      suggestedClassNextStep: 'Do a 2-minute paired explanation of series resistors.',
      transcriptReliability: 'ok',
      reliabilityNote: null,
      isPartial: false,
      mode: 'mock',
      demoLabel: 'Demo response',
    });
    expect(FacultyGroupSummaryPublicSchema.safeParse(group).success).toBe(true);
    expect(FacultyGroupSummaryPublicSchema.safeParse({ ...group, participantCount: 2 }).success).toBe(false);
    expect(() =>
      FacultyGroupSummaryPublicSchema.parse({ ...group, leaderboard: [] }),
    ).toThrow();
  });

  it('requires full re-consent from every participant after a peer reconnects', async () => {
    const { userStore, roomManager } = setupManager();
    const u1 = await createUser(userStore, 'r1@edu.in', 'ReconOne');
    const u2 = await createUser(userStore, 'r2@edu.in', 'ReconTwo');

    const { roomId, joinCode } = await roomManager.createPrivateRoom({
      userId: u1.id,
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      textOnly: false,
      useRealName: false,
    });
    await roomManager.joinPrivateRoom({ userId: u2.id, joinCode, textOnly: false, useRealName: false });
    roomManager.setMinutesConsent(roomId, u1.id, true);
    expect(roomManager.setMinutesConsent(roomId, u2.id, true)!.status).toBe('active');

    // Simulate u2 reconnecting
    const room = roomManager.getRoomById(roomId)!;
    (
      roomManager as unknown as {
        pauseMinutesForReconnect: (r: typeof room, uid: string) => void;
      }
    ).pauseMinutesForReconnect(room, u2.id);

    const paused = roomManager.getMinutesState(roomId)!;
    expect(paused.status).toBe('paused');
    expect(paused.consentedCount).toBe(0);
    expect(roomManager.hasMinutesConsentHistory(roomId, u1.id)).toBe(true);
    expect(roomManager.hasMinutesConsentHistory(roomId, u2.id)).toBe(true);

    // u2 alone re-consenting must NOT reactivate until u1 also re-consents
    expect(roomManager.setMinutesConsent(roomId, u2.id, true)!.status).toBe('awaiting_consent');
    expect(roomManager.setMinutesConsent(roomId, u1.id, true)!.status).toBe('active');
  });
});
