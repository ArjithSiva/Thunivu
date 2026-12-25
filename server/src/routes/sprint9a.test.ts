import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { SyllabusResponseSchema } from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { InMemorySessionStore } from '../services/sessionStore.js';
import { InMemoryVivaStore } from '../services/vivaStore.js';
import { InMemoryWarmupStore } from '../services/warmupStore.js';
import { InMemoryWordBankStore } from '../services/wordBankStore.js';

function assertZeroPeerOrGiverKeys(value: unknown, path = 'root') {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertZeroPeerOrGiverKeys(item, `${path}[${idx}]`));
    return;
  }
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (/giver|fromUserId/i.test(key)) {
      throw new Error(`Forbidden giver key "${key}" found at ${path}`);
    }
    assertZeroPeerOrGiverKeys(val, `${path}.${key}`);
  }
}

async function registerStudent(app: ReturnType<typeof createApp>, email: string, password = 'securePassword1!') {
  const agent = request.agent(app);
  const csrf = (await agent.get('/api/auth/csrf')).body.csrfToken as string;
  const res = await agent
    .post('/api/auth/register')
    .set('x-csrf-token', csrf)
    .send({
      role: 'student',
      email,
      password,
      name: email.split('@')[0],
      college: 'Anna University',
      department: 'ECE',
      semester: 1,
      schoolMedium: 'tamil',
      consents: {
        isAdultConfirmed: true,
        audioProcessing: true,
        analytics: true,
        transparencyAcknowledged: true,
      },
    });
  return { agent, csrf, userId: res.body.user.id as string, password };
}

describe('Sprint 9A — Regulation Filtering & DPDP Privacy Controls', () => {
  const env = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'sprint9a-test-secret-at-least-16-chars',
  });

  it('filters /api/syllabus by regulation=R2021 and regulation=R2025', async () => {
    const app = createApp(env);

    const r21 = await request(app).get('/api/syllabus?regulation=R2021');
    expect(r21.status).toBe(200);
    const parsed21 = SyllabusResponseSchema.parse(r21.body);
    expect(parsed21.subjects.length).toBeGreaterThanOrEqual(4);
    expect(parsed21.subjects.every((s) => s.regulationCode === 'R2021')).toBe(true);

    const r25 = await request(app).get('/api/syllabus?regulation=R2025');
    expect(r25.status).toBe(200);
    const parsed25 = SyllabusResponseSchema.parse(r25.body);
    expect(parsed25.subjects.length).toBeGreaterThanOrEqual(2);
    expect(parsed25.subjects.every((s) => s.regulationCode === 'R2025')).toBe(true);
    expect(parsed25.subjects.every((s) => s.needsFacultyReview)).toBe(true);
  });

  it('exports strictly own data (zero peer turns/giver IDs) and deletes account cleanly', async () => {
    const sessionStore = new InMemorySessionStore();
    const vivaStore = new InMemoryVivaStore();
    const wordBankStore = new InMemoryWordBankStore();
    const warmupStore = new InMemoryWarmupStore();
    const app = createApp(env, { sessionStore, vivaStore, wordBankStore, warmupStore });

    const studentA = await registerStudent(app, 'dpdp-a@example.edu');
    const studentB = await registerStudent(app, 'dpdp-b@example.edu');

    await sessionStore.createSession({
      roomId: 'dpdp-room',
      mode: 'public',
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      participants: [
        { userId: studentA.userId, sessionPeerId: 'pA', displayName: 'NodeA', avatar: 'wave', textOnly: true },
        { userId: studentB.userId, sessionPeerId: 'pB', displayName: 'NodeB', avatar: 'prism', textOnly: true },
      ],
    });
    await sessionStore.appendTurn({
      roomId: 'dpdp-room',
      roundNumber: 1,
      sessionPeerId: 'pA',
      userId: studentA.userId,
      role: 'explainer',
      text: 'OWN_TURN_ONLY_A',
      durationSeconds: 30,
    });
    await sessionStore.appendTurn({
      roomId: 'dpdp-room',
      roundNumber: 1,
      sessionPeerId: 'pB',
      userId: studentB.userId,
      role: 'explainer',
      text: 'PEER_SECRET_TURN_B',
      durationSeconds: 30,
    });
    await sessionStore.saveBadgeAward({
      sessionId: 'dpdp-room',
      giverUserId: studentB.userId,
      recipientUserId: studentA.userId,
      badgeTypeId: 'clear-explainer',
      topic: "Ohm's Law",
      isTwoPersonRoom: true,
    });

    await wordBankStore.upsert(studentA.userId, {
      term: 'Impedance',
      subjectCode: 'EE3251',
      definition: 'Total opposition to AC current.',
      tamilHint: '',
      exampleSentence: '',
      source: 'manual',
    });

    // Export for Student A must NOT contain Student B's turn, email, userId, or any giver key
    const exportRes = await studentA.agent.get('/api/auth/export-data');
    expect(exportRes.status).toBe(200);
    assertZeroPeerOrGiverKeys(exportRes.body);
    const exportStr = JSON.stringify(exportRes.body);
    expect(exportStr).toContain('OWN_TURN_ONLY_A');
    expect(exportStr).toContain('Impedance');
    expect(exportStr).not.toContain('PEER_SECRET_TURN_B');
    expect(exportStr).not.toContain('dpdp-b@example.edu');
    expect(exportStr).not.toContain(studentB.userId);

    // Wrong password rejected
    const badDel = await studentA.agent
      .delete('/api/auth/me')
      .set('x-csrf-token', studentA.csrf)
      .send({ password: 'wrong-password' });
    expect(badDel.status).toBe(401);

    // Valid password permanently deletes account & personal stores and clears session
    const okDel = await studentA.agent
      .delete('/api/auth/me')
      .set('x-csrf-token', studentA.csrf)
      .send({ password: studentA.password });
    expect(okDel.status).toBe(200);
    expect(okDel.body).toEqual({ deleted: true });

    // Session cookie is invalidated
    const afterMe = await studentA.agent.get('/api/auth/me');
    expect(afterMe.status).toBe(401);
    expect(await wordBankStore.list(studentA.userId)).toHaveLength(0);
  });
});
