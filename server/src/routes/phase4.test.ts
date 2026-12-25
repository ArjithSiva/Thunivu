import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { ScaffoldResponseSchema, SttResponseSchema } from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';

async function authAgent(app: ReturnType<typeof createApp>) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body.csrfToken as string;

  await agent
    .post('/api/auth/register')
    .set('x-csrf-token', csrfToken)
    .send({
      role: 'student',
      email: 'stt-user@example.edu',
      password: 'securePassword1!',
      name: 'STT Tester',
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

  return { agent, csrfToken };
}

describe('Phase 4 STT & Scaffolder API', () => {
  const testEnv = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
  });

  it('handles English & Tamil STT mocks, sets audioDiscarded, and rejects invalid MIME', async () => {
    const app = createApp(testEnv);
    const { agent, csrfToken } = await authAgent(app);

    const enRes = await agent
      .post('/api/stt/english')
      .set('x-csrf-token', csrfToken)
      .attach('audio', Buffer.from('fake-webm'), {
        filename: 'turn.webm',
        contentType: 'audio/webm',
      });
    expect(enRes.status).toBe(200);
    const enParsed = SttResponseSchema.parse(enRes.body);
    expect(enParsed.language).toBe('en');
    expect(enParsed.demoLabel).toBe('Demo response');
    expect(enParsed.audioDiscarded).toBe(true);

    const taRes = await agent
      .post('/api/stt/tamil')
      .set('x-csrf-token', csrfToken)
      .attach('audio', Buffer.from('fake-webm'), {
        filename: 'clip.webm',
        contentType: 'audio/webm',
      });
    expect(taRes.status).toBe(200);
    const taParsed = SttResponseSchema.parse(taRes.body);
    expect(taParsed.language).toBe('ta');
    expect(taParsed.demoLabel).toBe('Demo response');

    const badMime = await agent
      .post('/api/stt/english')
      .set('x-csrf-token', csrfToken)
      .attach('audio', Buffer.from('not-audio'), {
        filename: 'evil.txt',
        contentType: 'text/plain',
      });
    expect(badMime.status).toBe(400);
    expect(badMime.body.error.code).toBe('UNSUPPORTED_AUDIO_TYPE');
  });

  it('requires auth and returns validated mock scaffold when Gemini key absent', async () => {
    const app = createApp(testEnv);

    const unauth = await request(app).post('/api/scaffolder').send({ tamilText: 'ஓம் விதி' });
    expect(unauth.status).toBe(401);

    const { agent, csrfToken } = await authAgent(app);
    const res = await agent
      .post('/api/scaffolder')
      .set('x-csrf-token', csrfToken)
      .send({
        tamilText: 'மின்னழுத்தம் அதிகமானால் மின்னோட்டம் அதிகரிக்கும்',
        subjectCode: 'EE3251',
        topicTitle: "Ohm's Law",
      });
    expect(res.status).toBe(200);
    const parsed = ScaffoldResponseSchema.parse(res.body);
    expect(parsed.mode).toBe('mock');
    expect(parsed.demoLabel).toBe('Demo response');
  });
});
