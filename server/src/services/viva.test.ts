import { describe, expect, it, vi } from 'vitest';
import { AI_GENERATED_QUESTION_LABEL, FACULTY_BANK_LABEL } from '@thunivu/shared';
import { parseEnv } from '../config/env.js';
import { createVivaService, evaluateKeyPointsRuleBased } from './viva.js';

describe('Dr. Arivu Viva Service', () => {
  const baseEnv = parseEnv({
    NODE_ENV: 'test',
    JWT_SECRET: 'test-jwt-secret-value-at-least-16-chars',
    GEMINI_MODEL: 'gemini-primary-test',
    GEMINI_FALLBACK_MODEL: 'gemini-fallback-test',
  });

  it('evaluates referenceKeyPoints hit vs missed strictly against reference points', () => {
    const result = evaluateKeyPointsRuleBased(
      'According to Ohm law I = V / R, when resistance doubles the current becomes half.',
      ['current becomes half', 'Ohm’s law I = V / R', 'power dissipation increases'],
    );
    expect(result.keyPointsHit).toContain('current becomes half');
    expect(result.keyPointsHit).toContain('Ohm’s law I = V / R');
    expect(result.keyPointsMissed).toContain('power dissipation increases');
  });

  it('serves faculty/seeded bank first, then labels generated questions AI-generated', async () => {
    const service = createVivaService(baseEnv);
    const first = await service.getNextQuestion({
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      topicId: 'ee3251-u1-ohm',
      topicTitle: "Ohm's Law",
      difficulty: 1,
      mode: 'gentle',
      questionNumber: 1,
      askedQuestionIds: [],
    });
    expect(first.isAiGenerated).toBe(false);
    expect(first.sourceLabel).toBe(FACULTY_BANK_LABEL);

    // After exhausting the bank question, fallback generates one labelled AI-generated
    const second = await service.getNextQuestion({
      subjectCode: 'EE3251',
      unitId: 'ee3251-u1',
      topicId: 'ee3251-u1-ohm',
      topicTitle: "Ohm's Law",
      difficulty: 1,
      mode: 'gentle',
      questionNumber: 2,
      askedQuestionIds: [first.questionId],
    });
    expect(second.isAiGenerated).toBe(true);
    expect(second.sourceLabel).toBe(AI_GENERATED_QUESTION_LABEL);
  });

  it('enforces 0 forced follow-ups at Level 1 and max 2 follow-ups at Level 2-3', async () => {
    const service = createVivaService(baseEnv);
    const qL1 = {
      questionId: 'q1',
      questionText: 'What is Ohm law?',
      isFollowup: false,
      followupNumber: 0,
      questionNumber: 1,
      durationSeconds: 60,
      isAiGenerated: false,
      sourceLabel: FACULTY_BANK_LABEL,
      referenceKeyPoints: ['current becomes half'],
    };

    const fuL1 = await service.maybeGenerateFollowup({
      subjectCode: 'EE3251',
      topicTitle: "Ohm's Law",
      difficulty: 1,
      currentQuestion: qL1,
      answerTranscript: 'Voltage is proportional to current in a resistor.',
      timedOut: false,
    });
    expect(fuL1).toBeNull();

    const fu1 = await service.maybeGenerateFollowup({
      subjectCode: 'EE3251',
      topicTitle: "Ohm's Law",
      difficulty: 2,
      currentQuestion: qL1,
      answerTranscript: 'Because resistance opposes current flow in the circuit.',
      timedOut: false,
    });
    expect(fu1).not.toBeNull();
    expect(fu1!.followupNumber).toBe(1);

    const fu2 = await service.maybeGenerateFollowup({
      subjectCode: 'EE3251',
      topicTitle: "Ohm's Law",
      difficulty: 2,
      currentQuestion: fu1!,
      answerTranscript: 'If voltage stays constant, current decreases when resistance rises.',
      timedOut: false,
    });
    expect(fu2).not.toBeNull();
    expect(fu2!.followupNumber).toBe(2);

    const fu3 = await service.maybeGenerateFollowup({
      subjectCode: 'EE3251',
      topicTitle: "Ohm's Law",
      difficulty: 2,
      currentQuestion: fu2!,
      answerTranscript: 'The power dissipated would also change across the resistor.',
      timedOut: false,
    });
    expect(fu3).toBeNull();
  });

  it('falls back from GEMINI_MODEL to GEMINI_FALLBACK_MODEL to labelled Demo response mock', async () => {
    const calls: string[] = [];
    const customCaller = vi.fn(async (model: string) => {
      calls.push(model);
      if (model === 'gemini-primary-test') {
        throw new Error('Primary overloaded');
      }
      return JSON.stringify({
        keyPointsHit: ['current becomes half'],
        keyPointsMissed: ['Ohm’s law I = V / R'],
        suggestions: ['Mention I = V / R explicitly.', 'Add a short closing summary line.'],
        modelAnswerSkeleton: 'State I = V / R, then explain that doubling R halves I.',
      });
    });

    const serviceWithFallback = createVivaService(baseEnv, { customCaller });
    const fb = await serviceWithFallback.evaluateAnswer({
      subjectCode: 'EE3251',
      question: {
        questionId: 'viva-ee-1',
        questionText: 'If you double resistance with constant voltage, what happens to current?',
        isFollowup: false,
        followupNumber: 0,
        questionNumber: 1,
        durationSeconds: 60,
        isAiGenerated: false,
        sourceLabel: FACULTY_BANK_LABEL,
        referenceKeyPoints: ['current becomes half', 'Ohm’s law I = V / R'],
      },
      answerTranscript: 'When resistance doubles, the current becomes half.',
      timedOut: false,
    });
    expect(calls).toEqual(['gemini-primary-test', 'gemini-fallback-test']);
    expect(fb.mode).toBe('live');
    expect(fb.demoLabel).toBeNull();
    expect(fb.keyPointsHit).toEqual(['current becomes half']);

    // Both models fail -> graceful labelled mock fallback
    const alwaysFail = createVivaService(baseEnv, {
      customCaller: async () => {
        throw new Error('All models down');
      },
    });
    const mockFb = await alwaysFail.evaluateAnswer({
      subjectCode: 'EE3251',
      question: {
        questionId: 'viva-ee-1',
        questionText: 'If you double resistance with constant voltage, what happens to current?',
        isFollowup: false,
        followupNumber: 0,
        questionNumber: 1,
        durationSeconds: 60,
        isAiGenerated: false,
        sourceLabel: FACULTY_BANK_LABEL,
        referenceKeyPoints: ['current becomes half', 'Ohm’s law I = V / R'],
      },
      answerTranscript: 'When resistance doubles, the current becomes half.',
      timedOut: false,
    });
    expect(mockFb.mode).toBe('mock');
    expect(mockFb.demoLabel).toBe('Demo response');
  });
});
