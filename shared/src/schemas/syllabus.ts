import { z } from 'zod';
import { COURSE_CODES } from '../constants/courses.js';

export const RegulationSchema = z.enum(['R2021', 'R2025']);
export type Regulation = z.infer<typeof RegulationSchema>;

export const PromptLevelSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type PromptLevel = z.infer<typeof PromptLevelSchema>;

export const GlossaryTermSchema = z.object({
  term: z.string().min(1),
  definition: z.string().min(1),
  tamilHint: z.string().min(1).optional(),
  needsReview: z.boolean().default(true),
});
export type GlossaryTerm = z.infer<typeof GlossaryTermSchema>;

export const TopicSchema = z.object({
  id: z.string().min(1),
  unitId: z.string().min(1),
  subjectCode: z.enum(COURSE_CODES),
  title: z.string().min(1),
  summary: z.string().min(1),
  glossary: z.array(GlossaryTermSchema),
  needsFacultyReview: z.boolean().default(true),
});
export type Topic = z.infer<typeof TopicSchema>;

export const UnitSchema = z.object({
  id: z.string().min(1),
  subjectCode: z.enum(COURSE_CODES),
  unitNumber: z.number().int().min(1).max(10),
  title: z.string().min(1),
  topics: z.array(TopicSchema),
  needsFacultyReview: z.boolean().default(true),
});
export type Unit = z.infer<typeof UnitSchema>;

export const SubjectSchema = z.object({
  code: z.enum(COURSE_CODES),
  name: z.string().min(1),
  shortName: z.string().min(1),
  regulation: z.string().default('Anna University R2021 (placeholder)'),
  regulationCode: RegulationSchema.optional().default('R2021'),
  needsFacultyReview: z.boolean().default(true),
  reviewNote: z.string().optional(),
  units: z.array(UnitSchema),
});
export type Subject = z.infer<typeof SubjectSchema>;

export const SpeakingPromptSchema = z.object({
  id: z.string().min(1),
  subjectCode: z.enum(COURSE_CODES),
  unitId: z.string().min(1),
  topicId: z.string().min(1),
  level: PromptLevelSchema,
  levelLabel: z.enum(['Define & example', 'Compare & contrast', 'Apply to a mini problem']),
  promptText: z.string().min(1),
  durationSeconds: z.number().int().min(30).max(180).default(90),
  referenceKeyPoints: z.array(z.string().min(1)).min(2),
  source: z.enum(['seeded_placeholder', 'faculty_bank', 'ai_generated']).default('seeded_placeholder'),
  needsFacultyReview: z.boolean().default(true),
});
export type SpeakingPrompt = z.infer<typeof SpeakingPromptSchema>;

export const VivaQuestionSchema = z.object({
  id: z.string().min(1),
  subjectCode: z.enum(COURSE_CODES),
  unitId: z.string().min(1),
  topicId: z.string().min(1),
  level: PromptLevelSchema,
  questionText: z.string().min(1),
  referenceKeyPoints: z.array(z.string().min(1)).min(2),
  source: z.enum(['seeded_placeholder', 'faculty_bank', 'ai_generated']).default('seeded_placeholder'),
  needsFacultyReview: z.boolean().default(true),
});
export type VivaQuestion = z.infer<typeof VivaQuestionSchema>;

export const ScheduledSessionSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  subjectCode: z.enum(COURSE_CODES),
  unitId: z.string().min(1),
  startsAt: z.string().datetime(),
  durationMinutes: z.number().int().min(15).max(90),
  hostLabel: z.string().min(1),
});
export type ScheduledSession = z.infer<typeof ScheduledSessionSchema>;

export const RoleCardSchema = z.object({
  role: z.enum(['explainer', 'questioner', 'summarizer']),
  title: z.string(),
  goal: z.string(),
  defaultDurationSeconds: z.number().int(),
  starters: z.array(z.string()),
});
export type RoleCard = z.infer<typeof RoleCardSchema>;

export const SyllabusResponseSchema = z.object({
  subjects: z.array(SubjectSchema),
  prompts: z.array(SpeakingPromptSchema),
  vivaQuestions: z.array(VivaQuestionSchema),
  roleCards: z.array(RoleCardSchema),
  scheduledSessions: z.array(ScheduledSessionSchema),
  demoNotice: z.string().nullable(),
});
export type SyllabusResponse = z.infer<typeof SyllabusResponseSchema>;
