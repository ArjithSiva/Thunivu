import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { parseEnv } from './config/env.js';

function createTestApp() {
  const env = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-must-be-at-least-32-chars-long',
    CLIENT_URL: 'http://localhost:5173',
  });
  return createApp(env);
}

async function registerAndGetAuth(
  app: ReturnType<typeof createApp>,
  email: string,
  pseudonym: string,
) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrf = (csrfRes.body as { csrfToken: string }).csrfToken;

  const regRes = await agent
    .post('/api/auth/register')
    .set('x-csrf-token', csrf)
    .send({
      role: 'student',
      name: `Real Name ${pseudonym}`,
      email,
      college: 'Anna Univ Test',
      department: 'ECE',
      semester: 1,
      schoolMedium: 'tamil',
      password: 'Password123!',
      consents: {
        isAdultConfirmed: true,
        audioProcessing: true,
        analytics: true,
        transparencyAcknowledged: true,
      },
    });
  expect(regRes.status).toBe(201);

  await agent
    .patch('/api/auth/profile')
    .set('x-csrf-token', csrf)
    .send({ pseudonym, displayMode: 'pseudonym' });

  return { agent, csrf };
}

describe('Sprint 9B — Abstract Viva & Mutual Practice Partners', () => {
  it('supports lab/project abstract viva mode and rejects >1200 char abstracts', async () => {
    const app = createTestApp();
    const { agent, csrf } = await registerAndGetAuth(app, 'abstract1@test.edu', 'Abstract_One');

    const tooLong = await agent
      .post('/api/viva/sessions')
      .set('x-csrf-token', csrf)
      .send({
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        customAbstract: 'a'.repeat(1205),
      });
    expect(tooLong.status).toBe(400);

    const ok = await agent
      .post('/api/viva/sessions')
      .set('x-csrf-token', csrf)
      .send({
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        difficulty: 2,
        mode: 'gentle',
        questionCount: 3,
        confidencePre: 2,
        customAbstract:
          'This mini-project builds a solar-powered water pump controller using a buck converter and microcontroller to protect against dry-run current.',
      });
    expect(ok.status).toBe(201);
    const body = ok.body as {
      topicTitle: string;
      currentQuestion: { isAiGenerated: boolean; sourceLabel: string; questionText: string };
    };
    expect(body.topicTitle).toBe('Lab / project abstract viva');
    expect(body.currentQuestion.isAiGenerated).toBe(true);
    expect(body.currentQuestion.sourceLabel).toContain('AI-generated');
    expect(body.currentQuestion.questionText.length).toBeGreaterThan(15);
  });

  it('keeps one-sided practice partner requests hidden until mutual and never leaks PII', async () => {
    const app = createTestApp();
    const a = await registerAndGetAuth(app, 'partnerA@test.edu', 'Circuit_A1');
    const b = await registerAndGetAuth(app, 'partnerB@test.edu', 'Photon_B2');

    // A requests B -> still hidden
    const reqAB = await a.agent
      .post('/api/partners/request')
      .set('x-csrf-token', a.csrf)
      .send({ targetPseudonym: 'Photon_B2', sharedSubject: 'EE3251' });
    expect(reqAB.status).toBe(201);

    const listA1 = await a.agent.get('/api/partners');
    expect((listA1.body as { partners: unknown[] }).partners).toHaveLength(0);

    const listB1 = await b.agent.get('/api/partners');
    expect((listB1.body as { partners: unknown[] }).partners).toHaveLength(0);

    // B requests A -> now mutual!
    const reqBA = await b.agent
      .post('/api/partners/request')
      .set('x-csrf-token', b.csrf)
      .send({ targetPseudonym: 'Circuit_A1', sharedSubject: 'EE3251' });
    expect(reqBA.status).toBe(201);

    const listA2 = await a.agent.get('/api/partners');
    const partnersA = (listA2.body as { partners: Array<Record<string, unknown>> }).partners;
    expect(partnersA).toHaveLength(1);
    expect(partnersA[0]!.pseudonym).toBe('Photon_B2');
    expect(partnersA[0]!.sharedSubject).toBe('EE3251');
    expect(partnersA[0]).not.toHaveProperty('email');
    expect(partnersA[0]).not.toHaveProperty('name');
    expect(partnersA[0]).not.toHaveProperty('phone');

    // Delete removes link for BOTH users
    const del = await a.agent
      .delete(`/api/partners/${String(partnersA[0]!.partnerId)}`)
      .set('x-csrf-token', a.csrf);
    expect(del.status).toBe(200);

    const listB2 = await b.agent.get('/api/partners');
    expect((listB2.body as { partners: unknown[] }).partners).toHaveLength(0);
  });
});
