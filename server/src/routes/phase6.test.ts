import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  AI_GENERATED_QUESTION_LABEL,
  HistoryResponseSchema,
  VivaAnswerResponseSchema,
  VivaHintResponseSchema,
  VivaSessionSchema,
} from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { InMemoryVivaStore } from '../services/vivaStore.js';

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
        isAdultConfirmed: false, // Viva must still work regardless of 18+ peer-room gate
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

describe('Phase 6 AI Viva Simulator (Dr. Arivu) Routes', () => {
  const testEnv = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
  });

  it('allows Gentle hints, rejects Exam hints (400), and enforces ownership & permanent delete', async () => {
    const vivaStore = new InMemoryVivaStore();
    const app = createApp(testEnv, { vivaStore });

    const studentA = await registerStudent(app, 'viva-a@example.edu');
    const studentB = await registerStudent(app, 'viva-b@example.edu');

    // Start Gentle mode session for Student A (works even with isAdultConfirmed: false)
    const gentleStart = await studentA.agent
      .post('/api/viva/sessions')
      .set('x-csrf-token', studentA.csrfToken)
      .send({
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        topicId: 'ee3251-u1-ohm',
        difficulty: 1,
        mode: 'gentle',
        questionCount: 2,
        confidencePre: 2,
      });
    expect(gentleStart.status).toBe(201);
    const gentleSession = VivaSessionSchema.parse(gentleStart.body);
    expect(gentleSession.introMessage).toContain('private');

    // Hint allowed in Gentle mode
    const gentleHint = await studentA.agent
      .post(`/api/viva/sessions/${gentleSession.id}/hint`)
      .set('x-csrf-token', studentA.csrfToken);
    expect(gentleHint.status).toBe(200);
    expect(VivaHintResponseSchema.parse(gentleHint.body).hint.length).toBeGreaterThan(5);

    // Privacy: Student B cannot read or delete Student A's session
    const bRead = await studentB.agent.get(`/api/viva/sessions/${gentleSession.id}`);
    expect(bRead.status).toBe(403);
    const bDel = await studentB.agent
      .delete(`/api/viva/sessions/${gentleSession.id}`)
      .set('x-csrf-token', studentB.csrfToken);
    expect(bDel.status).toBe(403);

    // Answer Q1 (bank question) -> Q2 should be AI-generated with verification label
    const ans1 = await studentA.agent
      .post(`/api/viva/sessions/${gentleSession.id}/answer`)
      .set('x-csrf-token', studentA.csrfToken)
      .send({
        answerTranscript:
          'First, by Ohm law I = V / R, when resistance doubles the current becomes half. In summary, current reduces.',
        durationSeconds: 32,
      });
    expect(ans1.status).toBe(200);
    const parsedAns1 = VivaAnswerResponseSchema.parse(ans1.body);
    expect(parsedAns1.feedback.keyPointsHit.length).toBeGreaterThanOrEqual(1);
    expect(parsedAns1.nextQuestion?.isAiGenerated).toBe(true);
    expect(parsedAns1.nextQuestion?.sourceLabel).toBe(AI_GENERATED_QUESTION_LABEL);

    // Answer Q2 and complete session
    await studentA.agent
      .post(`/api/viva/sessions/${gentleSession.id}/answer`)
      .set('x-csrf-token', studentA.csrfToken)
      .send({
        answerTranscript: 'Resistance controls current safely in circuits like LEDs.',
        durationSeconds: 25,
      });

    const completed = await studentA.agent
      .post(`/api/viva/sessions/${gentleSession.id}/complete`)
      .set('x-csrf-token', studentA.csrfToken)
      .send({ confidencePost: 4 });
    expect(completed.status).toBe(200);
    const compSession = VivaSessionSchema.parse(completed.body);
    expect(compSession.summary?.confidenceDelta).toBe(2);

    // Appears in Student A's private history
    const hist1 = await studentA.agent.get('/api/history');
    expect(hist1.status).toBe(200);
    expect(HistoryResponseSchema.parse(hist1.body).vivaSessions).toHaveLength(1);

    // Permanent delete removes from /api/history and GET returns 404
    const delRes = await studentA.agent
      .delete(`/api/viva/sessions/${gentleSession.id}`)
      .set('x-csrf-token', studentA.csrfToken);
    expect(delRes.status).toBe(200);
    expect((await studentA.agent.get(`/api/viva/sessions/${gentleSession.id}`)).status).toBe(404);
    const hist2 = await studentA.agent.get('/api/history');
    expect(HistoryResponseSchema.parse(hist2.body).vivaSessions).toHaveLength(0);

    // Exam mode rejects hints with 400
    const examStart = await studentA.agent
      .post('/api/viva/sessions')
      .set('x-csrf-token', studentA.csrfToken)
      .send({
        subjectCode: 'PH3151',
        unitId: 'ph3151-u1',
        difficulty: 2,
        mode: 'exam',
        questionCount: 1,
        confidencePre: 3,
      });
    expect(examStart.status).toBe(201);
    const examSession = VivaSessionSchema.parse(examStart.body);
    const examHint = await studentA.agent
      .post(`/api/viva/sessions/${examSession.id}/hint`)
      .set('x-csrf-token', studentA.csrfToken);
    expect(examHint.status).toBe(400);
  });
});
