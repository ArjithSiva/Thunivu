import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  CsvImportResultSchema,
  FacultyAnalyticsResponseSchema,
  WarmupPromptResponseSchema,
  WarmupSubmitResponseSchema,
  WordBankItemSchema,
  WordBankListResponseSchema,
} from '@thunivu/shared';
import { createApp } from '../app.js';
import { parseEnv } from '../config/env.js';
import { InMemorySessionStore } from '../services/sessionStore.js';
import { InMemorySyllabusStore } from '../services/syllabusStore.js';
import { InMemoryVivaStore } from '../services/vivaStore.js';
import { sanitizeCsvCell } from './faculty.js';

function assertNoForbiddenPiiKeys(value: unknown, path = 'root') {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    value.forEach((item, idx) => assertNoForbiddenPiiKeys(item, `${path}[${idx}]`));
    return;
  }
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (/giver|email|userId|pseudonym|transcript|studentName/i.test(key)) {
      throw new Error(`Forbidden PII key "${key}" found at ${path}`);
    }
    assertNoForbiddenPiiKeys(val, `${path}.${key}`);
  }
}

async function registerUser(
  app: ReturnType<typeof createApp>,
  role: 'student' | 'faculty',
  email: string,
  name: string,
) {
  const agent = request.agent(app);
  const csrfRes = await agent.get('/api/auth/csrf');
  const csrfToken = csrfRes.body.csrfToken as string;
  const regRes = await agent
    .post('/api/auth/register')
    .set('x-csrf-token', csrfToken)
    .send({
      role,
      email,
      password: 'securePassword1!',
      name,
      college: 'Anna University',
      department: 'ECE',
      semester: 1,
      schoolMedium: 'tamil',
      ...(role === 'faculty' ? { facultyInviteCode: 'TEST-INVITE-CODE' } : {}),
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
    pseudonym: (regRes.body.user.pseudonym as string | undefined) ?? '',
  };
}

describe('Phase 7 Faculty Tools, Word Bank & 60s Warm-up', () => {
  const testEnv = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
    FACULTY_INVITE_CODE: 'TEST-INVITE-CODE',
  });

  it('sanitizes CSV formula injection prefixes', () => {
    expect(sanitizeCsvCell('=cmd|"/c calc"!A0')).not.toMatch(/^[=+\-@]/);
    expect(sanitizeCsvCell('+SUM(A1:A2)')).not.toMatch(/^[=+\-@]/);
    expect(sanitizeCsvCell('@alert(1)')).not.toMatch(/^[=+\-@]/);
  });

  it('enforces strict faculty auth (403 for students) and zero PII in analytics', async () => {
    const sessionStore = new InMemorySessionStore();
    const syllabusStore = new InMemorySyllabusStore();
    const vivaStore = new InMemoryVivaStore();
    const app = createApp(testEnv, { sessionStore, syllabusStore, vivaStore });

    const student = await registerUser(app, 'student', 'priya.secret@example.edu', 'PriyaSecret');
    const faculty = await registerUser(app, 'faculty', 'prof@example.edu', 'Dr. Kumar');

    // Seed speaking session + badge + viva
    await sessionStore.createSession({
      roomId: 'room-agg-1',
      mode: 'public',
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      level: 1,
      participants: [
        {
          userId: student.userId,
          sessionPeerId: 'p1',
          displayName: student.pseudonym,
          avatar: 'wave',
          textOnly: true,
        },
      ],
    });
    await sessionStore.appendTurn({
      roomId: 'room-agg-1',
      roundNumber: 1,
      sessionPeerId: 'p1',
      userId: student.userId,
      role: 'explainer',
      text: 'This thing is useful in a circuit.',
      durationSeconds: 45,
    });
    await sessionStore.endSession('room-agg-1', 'completed');

    // Student MUST receive 403 on all /api/faculty/* routes
    expect((await student.agent.get('/api/faculty/analytics')).status).toBe(403);
    expect(
      (
        await student.agent
          .post('/api/faculty/scheduled')
          .set('x-csrf-token', student.csrfToken)
          .send({
            title: 'Unauthorized Session',
            subjectCode: 'EE3251',
            unitId: 'ee3251-u1',
            startsAt: new Date(Date.now() + 86400000).toISOString(),
            durationMinutes: 30,
          })
      ).status,
    ).toBe(403);

    // Faculty receives strictly anonymized aggregate response
    const analyticsRes = await faculty.agent.get('/api/faculty/analytics');
    expect(analyticsRes.status).toBe(200);
    const analytics = FacultyAnalyticsResponseSchema.parse(analyticsRes.body);
    assertNoForbiddenPiiKeys(analytics);
    const rawStr = JSON.stringify(analytics);
    expect(rawStr).not.toContain('priya.secret@example.edu');
    expect(rawStr).not.toContain('PriyaSecret');
    expect(rawStr).not.toContain(student.userId);
    if (student.pseudonym) {
      expect(rawStr).not.toContain(student.pseudonym);
    }
    expect(analytics.totalActiveStudents).toBe(1);
    expect(analytics.totalCirclesCompleted).toBe(1);

    // CSV import: 1 valid row + 1 invalid row
    const csvRes = await faculty.agent
      .post('/api/faculty/syllabus/import-csv')
      .set('x-csrf-token', faculty.csrfToken)
      .send({
        csvText: [
          'subjectCode,unitNumber,unitTitle,topicTitle,topicSummary,glossaryTerms',
          'EE3251,2,Network Theorems,=Thevenin Theorem,Equivalent source,thevenin;load',
          'BADCODE,99,Invalid,Too short',
        ].join('\n'),
      });
    expect(csvRes.status).toBe(200);
    const csvResult = CsvImportResultSchema.parse(csvRes.body);
    expect(csvResult.importedCount).toBe(1);
    expect(csvResult.skippedCount).toBe(1);
    expect(csvResult.addedTopics[0]?.topicTitle).toBe('Thevenin Theorem');

    // Scheduled session appears live in GET /api/syllabus/scheduled
    const schedRes = await faculty.agent
      .post('/api/faculty/scheduled')
      .set('x-csrf-token', faculty.csrfToken)
      .send({
        title: 'Section A – Circuits practice 6–7 pm',
        subjectCode: 'EE3251',
        unitId: 'ee3251-u1',
        startsAt: new Date(Date.now() + 86400000).toISOString(),
        durationMinutes: 30,
        hostLabel: 'Prof. Kumar',
      });
    expect(schedRes.status).toBe(201);

    const studentSched = await student.agent.get('/api/syllabus/scheduled');
    expect(studentSched.status).toBe(200);
    expect(studentSched.body.sessions).toHaveLength(1);
    expect(studentSched.body.sessions[0].title).toBe('Section A – Circuits practice 6–7 pm');

    // Faculty-added viva question is immediately picked up by Dr. Arivu as "Faculty bank"
    const vqRes = await faculty.agent
      .post('/api/faculty/viva-questions')
      .set('x-csrf-token', faculty.csrfToken)
      .send({
        subjectCode: 'PH3151',
        unitId: 'ph3151-u1',
        topicId: 'ph3151-u1-elasticity',
        level: 3,
        questionText: 'How would doubling beam depth affect deflection under the same load?',
        referenceKeyPoints: ['deflection reduces sharply', 'higher moment of inertia'],
      });
    expect(vqRes.status).toBe(201);

    const vivaStart = await student.agent
      .post('/api/viva/sessions')
      .set('x-csrf-token', student.csrfToken)
      .send({
        subjectCode: 'PH3151',
        unitId: 'ph3151-u1',
        topicId: 'ph3151-u1-elasticity',
        difficulty: 3,
        mode: 'gentle',
        questionCount: 1,
        confidencePre: 3,
      });
    expect(vivaStart.status).toBe(201);
    expect(vivaStart.body.currentQuestion.sourceLabel).toBe('Faculty bank');
    expect(vivaStart.body.currentQuestion.questionText).toContain('doubling beam depth');
  });

  it('supports Word Bank CRUD with strict ownership isolation and 60s Warm-up', async () => {
    const app = createApp(testEnv);
    const studentA = await registerUser(app, 'student', 'wb-a@example.edu', 'Student A');
    const studentB = await registerUser(app, 'student', 'wb-b@example.edu', 'Student B');

    const addRes = await studentA.agent
      .post('/api/word-bank')
      .set('x-csrf-token', studentA.csrfToken)
      .send({
        term: 'Attenuation',
        subjectCode: 'PH3151',
        definition: 'Loss of signal strength inside a fiber.',
        tamilHint: 'சிக்னல் பலவீனம்',
        source: 'viva',
      });
    expect(addRes.status).toBe(201);
    const created = WordBankItemSchema.parse(addRes.body);

    // Student B cannot edit or delete Student A's entry
    expect(
      (
        await studentB.agent
          .patch(`/api/word-bank/${created.id}`)
          .set('x-csrf-token', studentB.csrfToken)
          .send({ mastered: true })
      ).status,
    ).toBe(403);
    expect(
      (
        await studentB.agent
          .delete(`/api/word-bank/${created.id}`)
          .set('x-csrf-token', studentB.csrfToken)
      ).status,
    ).toBe(403);

    // Student A can mark mastered & search
    const patchRes = await studentA.agent
      .patch(`/api/word-bank/${created.id}`)
      .set('x-csrf-token', studentA.csrfToken)
      .send({ mastered: true });
    expect(patchRes.status).toBe(200);
    expect(WordBankItemSchema.parse(patchRes.body).mastered).toBe(true);

    const listRes = await studentA.agent.get('/api/word-bank?q=signal');
    expect(listRes.status).toBe(200);
    expect(WordBankListResponseSchema.parse(listRes.body).items).toHaveLength(1);

    // 60-second Warm-up
    const todayRes = await studentA.agent.get('/api/warmup/today');
    expect(todayRes.status).toBe(200);
    const prompt = WarmupPromptResponseSchema.parse(todayRes.body);
    expect(prompt.durationSeconds).toBe(60);

    const submitRes = await studentA.agent
      .post('/api/warmup/submit')
      .set('x-csrf-token', studentA.csrfToken)
      .send({
        promptId: prompt.promptId,
        subjectCode: prompt.subjectCode,
        answerText:
          'First, stress and strain explain how materials respond to load. In summary, engineers use this to keep structures safe.',
        durationSeconds: 42,
      });
    expect(submitRes.status).toBe(201);
    const submitted = WarmupSubmitResponseSchema.parse(submitRes.body);
    expect(submitted.recentCountThisWeek).toBe(1);
    expect(submitted.totalCompleted).toBe(1);
  });
});
