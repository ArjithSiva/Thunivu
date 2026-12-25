import { describe, expect, it } from 'vitest';
import { assignRolesForRound, getTotalRoundsForGroup } from './constants/roleRotation.js';
import {
  SEEDED_PROMPTS,
  SEEDED_SUBJECTS,
  SEEDED_VIVA_QUESTIONS,
} from './constants/syllabusSeed.js';
import {
  SpeakingPromptSchema,
  SubjectSchema,
  VivaQuestionSchema,
} from './schemas/syllabus.js';

describe('Syllabus seed data', () => {
  it('validates all seeded subjects, prompts, and viva questions with zod', () => {
    for (const subject of SEEDED_SUBJECTS) {
      const parsed = SubjectSchema.parse(subject);
      expect(parsed.needsFacultyReview).toBe(true);
    }

    for (const prompt of SEEDED_PROMPTS) {
      const parsed = SpeakingPromptSchema.parse(prompt);
      expect(parsed.needsFacultyReview).toBe(true);
      expect(parsed.referenceKeyPoints.length).toBeGreaterThanOrEqual(2);
    }

    for (const question of SEEDED_VIVA_QUESTIONS) {
      const parsed = VivaQuestionSchema.parse(question);
      expect(parsed.needsFacultyReview).toBe(true);
    }
  });

  it('has at least 2 prompts per difficulty level (1-3) for every subject', () => {
    for (const subject of SEEDED_SUBJECTS) {
      for (const level of [1, 2, 3] as const) {
        const count = SEEDED_PROMPTS.filter(
          (p) => p.subjectCode === subject.code && p.level === level,
        ).length;
        expect(count, `${subject.code} level ${level}`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('flags CS3151 specifically to verify against CS3251', () => {
    const cs = SEEDED_SUBJECTS.find((s) => s.code === 'CS3151');
    expect(cs).toBeDefined();
    expect(cs?.reviewNote).toMatch(/CS3251/);
  });
});

describe('Role rotation', () => {
  it('gives every participant the Explainer role exactly once in a 3-person circle', () => {
    const participants = ['you', 'bridge-wave', 'ohm-spark'];
    const totalRounds = getTotalRoundsForGroup(participants.length);
    expect(totalRounds).toBe(3);

    const explainerCounts = new Map<string, number>();
    for (let round = 0; round < totalRounds; round += 1) {
      const assignments = assignRolesForRound(participants, round);
      const roles = assignments.map((a) => a.role);
      expect(roles).toContain('explainer');
      expect(roles).toContain('questioner');
      expect(roles).toContain('summarizer');

      const explainer = assignments.find((a) => a.role === 'explainer')!;
      explainerCounts.set(
        explainer.participantId,
        (explainerCounts.get(explainer.participantId) ?? 0) + 1,
      );
    }

    for (const id of participants) {
      expect(explainerCounts.get(id)).toBe(1);
    }
  });

  it('handles 2-person and 4-person groups cleanly', () => {
    const two = assignRolesForRound(['a', 'b'], 0);
    expect(two.map((x) => x.role)).toEqual(['explainer', 'questioner']);

    const four = assignRolesForRound(['a', 'b', 'c', 'd'], 0);
    expect(four.map((x) => x.role)).toEqual([
      'explainer',
      'questioner',
      'summarizer',
      'participant',
    ]);
  });
});
