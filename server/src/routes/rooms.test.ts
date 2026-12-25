import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { LiveKitTokenResponseSchema } from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';

async function registerAgent(
  app: ReturnType<typeof createApp>,
  email: string,
  isAdultConfirmed = true,
) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body.csrfToken as string;

  await agent
    .post('/api/auth/register')
    .set('x-csrf-token', csrfToken)
    .send({
      role: 'student',
      email,
      password: 'securePassword1!',
      name: 'Test Student',
      college: 'Anna University',
      department: 'ECE',
      semester: 1,
      schoolMedium: 'tamil',
      consents: {
        isAdultConfirmed,
        audioProcessing: true,
        analytics: true,
        transparencyAcknowledged: true,
      },
    });

  return { agent, csrfToken };
}

describe('Rooms, LiveKit & Report API', () => {
  const testEnv = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
  });

  it('creates/joins private circle, issues mock LiveKit token with random identity, and accepts reports', async () => {
    const app = createApp(testEnv);
    const owner = await registerAgent(app, 'owner@example.edu', true);
    const peer = await registerAgent(app, 'peer@example.edu', true);
    const outsider = await registerAgent(app, 'outsider@example.edu', true);

    const createRes = await owner.agent
      .post('/api/rooms/private')
      .set('x-csrf-token', owner.csrfToken)
      .send({ subjectCode: 'EE3251', unitId: 'ee3251-u1', level: 1, textOnly: false });

    expect(createRes.status).toBe(201);
    const { roomId, joinCode } = createRes.body as { roomId: string; joinCode: string };
    expect(joinCode).toMatch(/^[A-Z0-9]{6}$/);

    const joinRes = await peer.agent
      .post('/api/rooms/private/join')
      .set('x-csrf-token', peer.csrfToken)
      .send({ joinCode, textOnly: true });
    expect(joinRes.status).toBe(200);
    const peerSessionId = joinRes.body.sessionPeerId as string;

    // Outsider cannot request LiveKit token
    const denied = await outsider.agent
      .post(`/api/rooms/${roomId}/livekit-token`)
      .set('x-csrf-token', outsider.csrfToken);
    expect(denied.status).toBe(403);

    // Owner gets mock LiveKit token with random identity (not email)
    const tokenRes = await owner.agent
      .post(`/api/rooms/${roomId}/livekit-token`)
      .set('x-csrf-token', owner.csrfToken);
    expect(tokenRes.status).toBe(200);
    const parsed = LiveKitTokenResponseSchema.parse(tokenRes.body);
    expect(parsed.mode).toBe('mock');
    expect(parsed.demoLabel).toBe('Demo response');
    expect(parsed.identity).toMatch(/^lk_/);
    expect(parsed.recorded).toBe(false);

    // Report submission works with fixed reason enum
    const reportRes = await owner.agent
      .post(`/api/rooms/${roomId}/report`)
      .set('x-csrf-token', owner.csrfToken)
      .send({ targetSessionPeerId: peerSessionId, reason: 'off_topic_disruption', note: 'Interrupted repeatedly' });
    expect(reportRes.status).toBe(201);
    expect(reportRes.body.ok).toBe(true);
  });

  it('rejects private room creation for under-18 user', async () => {
    const app = createApp(testEnv);
    const minor = await registerAgent(app, 'minor2@example.edu', false);

    const res = await minor.agent
      .post('/api/rooms/private')
      .set('x-csrf-token', minor.csrfToken)
      .send({ subjectCode: 'EE3251', unitId: 'ee3251-u1', level: 1 });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ADULT_CONSENT_REQUIRED');
  });
});
