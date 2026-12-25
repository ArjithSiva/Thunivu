import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { HealthResponseSchema } from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';

describe('GET /api/health', () => {
  it('returns mock status for unconfigured services with CORS credentials header', async () => {
    const testEnv = parseEnv({
      NODE_ENV: 'test',
      PORT: '5000',
      CLIENT_URL: 'http://localhost:5173',
    });
    const app = createApp(testEnv);

    const res = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');

    const parsed = HealthResponseSchema.parse(res.body);
    expect(parsed.status).toBe('ok');
    expect(parsed.hasMockServices).toBe(true);
    expect(parsed.demoNotice).toContain('Demo response');
    expect(parsed.services.length).toBeGreaterThanOrEqual(8);
    expect(parsed.services.every((service) => service.mode === 'mock')).toBe(true);
  });

  it('returns 404 JSON envelope for unknown API routes', async () => {
    const testEnv = parseEnv({ NODE_ENV: 'test' });
    const app = createApp(testEnv);

    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
