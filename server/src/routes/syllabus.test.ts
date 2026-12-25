import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { SyllabusResponseSchema } from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';

describe('GET /api/syllabus', () => {
  const testEnv = parseEnv({ NODE_ENV: 'test' });

  it('returns seeded subjects, prompts, role cards, and faculty review flags', async () => {
    const app = createApp(testEnv);
    const res = await request(app).get('/api/syllabus');

    expect(res.status).toBe(200);
    const parsed = SyllabusResponseSchema.parse(res.body);
    expect(parsed.subjects.map((s) => s.code)).toEqual([
      'PH3151',
      'GE3151',
      'EE3251',
      'CS3151',
      'PH2511',
      'GE2511',
    ]);
    expect(parsed.subjects.every((s) => s.needsFacultyReview)).toBe(true);
    expect(parsed.roleCards).toHaveLength(3);
    expect(parsed.demoNotice).toContain('Demo response');
  });

  it('filters prompts by subject and difficulty level', async () => {
    const app = createApp(testEnv);
    const res = await request(app).get('/api/syllabus?subject=EE3251&level=2');

    expect(res.status).toBe(200);
    const parsed = SyllabusResponseSchema.parse(res.body);
    expect(parsed.subjects).toHaveLength(1);
    expect(parsed.subjects[0]?.code).toBe('EE3251');
    expect(parsed.prompts.length).toBeGreaterThanOrEqual(2);
    expect(parsed.prompts.every((p) => p.subjectCode === 'EE3251' && p.level === 2)).toBe(true);
  });

  it('returns 400 for invalid subject code', async () => {
    const app = createApp(testEnv);
    const res = await request(app).get('/api/syllabus?subject=INVALID999');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
