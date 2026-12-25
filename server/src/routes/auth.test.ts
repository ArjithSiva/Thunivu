import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuthResponseSchema, SocketTokenResponseSchema } from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';

async function getCsrfAgent(app: ReturnType<typeof createApp>) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body.csrfToken as string;
  return { agent, csrfToken };
}

describe('Auth API', () => {
  const testEnv = parseEnv({
    NODE_ENV: 'test',
    CLIENT_URL: 'http://localhost:5173',
    JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
    FACULTY_INVITE_CODE: 'FACULTY-2026',
  });

  it('rejects POST without CSRF token', async () => {
    const app = createApp(testEnv);
    const res = await request(app).post('/api/auth/login').send({
      email: 'student@example.edu',
      password: 'password123',
    });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('registers, returns /me, updates profile, issues socket-token, and logs out', async () => {
    const app = createApp(testEnv);
    const { agent, csrfToken } = await getCsrfAgent(app);

    const regRes = await agent
      .post('/api/auth/register')
      .set('x-csrf-token', csrfToken)
      .send({
        role: 'student',
        email: 'karthik@example.edu',
        password: 'securePassword1!',
        name: 'Karthik Subramanian',
        college: 'Anna University CEG',
        department: 'ECE',
        semester: 1,
        schoolMedium: 'tamil',
        consents: {
          isAdultConfirmed: false, // under-18 tester: peer rooms blocked
          audioProcessing: true,
          analytics: true,
          transparencyAcknowledged: true,
        },
      });

    expect(regRes.status).toBe(201);
    const regParsed = AuthResponseSchema.parse(regRes.body);
    expect(regParsed.user.role).toBe('student');
    expect(regParsed.user.canJoinPeerRooms).toBe(false);
    expect(regParsed.demoNotice).toContain('Demo response');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('karthik@example.edu');

    const patchRes = await agent
      .patch('/api/auth/profile')
      .set('x-csrf-token', csrfToken)
      .send({
        displayMode: 'pseudonym',
        avatar: 'wave',
        baselineConfidence: 2,
        enrolledSubjects: ['PH3151', 'EE3251'],
        consents: { isAdultConfirmed: true },
      });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.user.canJoinPeerRooms).toBe(true);
    expect(patchRes.body.user.avatar).toBe('wave');
    expect(patchRes.body.user.baselineConfidence).toBe(2);
    expect(patchRes.body.user.onboardingComplete).toBe(true);

    const socketRes = await agent
      .post('/api/auth/socket-token')
      .set('x-csrf-token', csrfToken);
    expect(socketRes.status).toBe(200);
    const socketParsed = SocketTokenResponseSchema.parse(socketRes.body);
    expect(socketParsed.expiresInSeconds).toBe(60);

    const logoutRes = await agent.post('/api/auth/logout').set('x-csrf-token', csrfToken);
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });

  it('requires valid FACULTY_INVITE_CODE for faculty registration', async () => {
    const app = createApp(testEnv);
    const { agent, csrfToken } = await getCsrfAgent(app);

    const badRes = await agent
      .post('/api/auth/register')
      .set('x-csrf-token', csrfToken)
      .send({
        role: 'faculty',
        email: 'prof@example.edu',
        password: 'securePassword1!',
        name: 'Dr. Kavitha',
        college: 'Anna University CEG',
        department: 'English',
        semester: 1,
        schoolMedium: 'english',
        facultyInviteCode: 'WRONG-CODE',
        consents: {
          isAdultConfirmed: true,
          audioProcessing: true,
          analytics: true,
          transparencyAcknowledged: true,
        },
      });
    expect(badRes.status).toBe(403);
    expect(badRes.body.error.code).toBe('INVALID_FACULTY_CODE');

    const okRes = await agent
      .post('/api/auth/register')
      .set('x-csrf-token', csrfToken)
      .send({
        role: 'faculty',
        email: 'prof@example.edu',
        password: 'securePassword1!',
        name: 'Dr. Kavitha',
        college: 'Anna University CEG',
        department: 'English',
        semester: 1,
        schoolMedium: 'english',
        facultyInviteCode: 'FACULTY-2026',
        consents: {
          isAdultConfirmed: true,
          audioProcessing: true,
          analytics: true,
          transparencyAcknowledged: true,
        },
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.user.role).toBe('faculty');
  });
});
