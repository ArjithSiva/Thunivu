import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  HistoryResponseSchema,
  SayItAgainResultSchema,
  SessionFeedbackResponseSchema,
} from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { InMemorySessionStore } from '../services/sessionStore.js';

function assertNoGiverKeys(value: unknown, path = 'root') {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoGiverKeys(item, `${path}[${idx}]`));
    return;
  }
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (/giver|fromUserId/i.test(key)) {
      throw new Error(`Forbidden giver key "${key}" found at ${path}`);
    }
    assertNoGiverKeys(val, `${path}.${key}`);
  }
}

async function registerStudent(app: ReturnType<typeof createApp>, email: string) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body.csrfToken as string;
  const regRes = await agent
    .post('/api/auth/register')
    .set('x-csrf-token', csrfToken)
    .send({
      role: 'student',
      email,
      password: 'securePassword1!',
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
  return {
    agent,
    csrfToken,
    userId: regRes.body.user.id as string,
  };
}

describe('Phase 5 Feedback, Badge Privacy, Say It Again & History', () => {
  const testEnv = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
  });

  it('enforces own-turns-only and strips giver IDs from every API response', async () => {
    const sessionStore = new InMemorySessionStore();
    const app = createApp(testEnv, { sessionStore });

    const studentA = await registerStudent(app, 'studenta@example.edu');
    const studentB = await registerStudent(app, 'studentb@example.edu');

    const sessionId = 'session_privacy_test';
    await sessionStore.createSession({
      roomId: sessionId,
      mode: 'public',
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      participants: [
        { userId: studentA.userId, sessionPeerId: 'pA', displayName: 'NodeLark', avatar: 'wave', textOnly: true },
        { userId: studentB.userId, sessionPeerId: 'pB', displayName: 'PrismKite', avatar: 'prism', textOnly: true },
      ],
    });
    await sessionStore.appendTurn({
      roomId: sessionId,
      roundNumber: 1,
      sessionPeerId: 'pA',
      userId: studentA.userId,
      role: 'explainer',
      text: 'This thing controls stuff in a circuit.',
      durationSeconds: 45,
    });
    await sessionStore.appendTurn({
      roomId: sessionId,
      roundNumber: 1,
      sessionPeerId: 'pB',
      userId: studentB.userId,
      role: 'explainer',
      text: 'SECRET_STUDENT_B_TURN',
      durationSeconds: 60,
    });

    // Save badge from B -> A, reject self-badge, reject duplicate
    expect(
      await sessionStore.saveBadgeAward({
        sessionId,
        giverUserId: studentA.userId,
        recipientUserId: studentA.userId,
        badgeTypeId: 'brave-attempt',
        topic: "Ohm's Law",
        isTwoPersonRoom: true,
      }),
    ).toBe(false);

    expect(
      await sessionStore.saveBadgeAward({
        sessionId,
        giverUserId: studentB.userId,
        recipientUserId: studentA.userId,
        badgeTypeId: 'brave-attempt',
        topic: "Ohm's Law",
        isTwoPersonRoom: true,
      }),
    ).toBe(true);

    expect(
      await sessionStore.saveBadgeAward({
        sessionId,
        giverUserId: studentB.userId,
        recipientUserId: studentA.userId,
        badgeTypeId: 'clear-explainer',
        topic: "Ohm's Law",
        isTwoPersonRoom: true,
      }),
    ).toBe(false);

    // Feedback for A must NOT contain B's turn or B's userId/email or any giver key
    const fbRes = await studentA.agent.get(`/api/sessions/${sessionId}/feedback`);
    expect(fbRes.status).toBe(200);
    const fb = SessionFeedbackResponseSchema.parse(fbRes.body);
    assertNoGiverKeys(fb);
    expect(JSON.stringify(fb)).not.toContain('SECRET_STUDENT_B_TURN');
    expect(JSON.stringify(fb)).not.toContain(studentB.userId);
    expect(JSON.stringify(fb)).not.toContain('studentb@example.edu');
    expect(fb.badgesReceived).toHaveLength(1);

    // Transcript for A must NOT contain B's turn
    const txRes = await studentA.agent.get(`/api/sessions/${sessionId}/transcript`);
    expect(txRes.status).toBe(200);
    expect(JSON.stringify(txRes.body)).not.toContain('SECRET_STUDENT_B_TURN');

    // Say it again improves score
    const retryRes = await studentA.agent
      .post(`/api/sessions/${sessionId}/say-it-again`)
      .set('x-csrf-token', studentA.csrfToken)
      .send({
        turnIndex: 0,
        role: 'explainer',
        revisedText:
          'First, resistance limits current when voltage is applied. In summary, it protects components.',
      });
    expect(retryRes.status).toBe(201);
    const retry = SayItAgainResultSchema.parse(retryRes.body);
    expect(retry.clarityDelta).toBeGreaterThan(0);

    // History returns badge wall without giver IDs
    const histRes = await studentA.agent.get('/api/history');
    expect(histRes.status).toBe(200);
    const hist = HistoryResponseSchema.parse(histRes.body);
    assertNoGiverKeys(hist);
    expect(hist.totalBadges).toBe(1);
    expect(hist.sessions).toHaveLength(1);
  });
});
