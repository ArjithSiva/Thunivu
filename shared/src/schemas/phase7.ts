import { z } from 'zod';
import { COURSE_CODES } from '../constants/courses.js';
import { PromptLevelSchema } from './syllabus.js';

// ---------- Faculty Analytics (STRICT aggregates only — zero PII) ----------
export const FacultyIssueMetricSchema = z
  .object({
    label: z.string(),
    count: z.number().int().nonnegative(),
    percent: z.number().min(0).max(100),
  })
  .strict();

export const FacultyBadgeMetricSchema = z
  .object({
    badgeTypeId: z.string(),
    label_en: z.string(),
    count: z.number().int().nonnegative(),
  })
  .strict();

export const FacultyVivaAggregateSchema = z
  .object({
    totalSessions: z.number().int().nonnegative(),
    gentleCount: z.number().int().nonnegative(),
    examCount: z.number().int().nonnegative(),
    avgConfidenceDelta: z.number().nullable(),
  })
  .strict();

export const FacultyAnalyticsResponseSchema = z
  .object({
    subjectFilter: z.string().nullable(),
    totalActiveStudents: z.number().int().nonnegative(),
    totalCirclesCompleted: z.number().int().nonnegative(),
    avgSessionDurationSeconds: z.number().nonnegative(),
    participationRatePercent: z.number().min(0).max(100),
    avgClarity: z.number().min(1).max(5).nullable(),
    avgStructure: z.number().min(1).max(5).nullable(),
    commonIssues: z.array(FacultyIssueMetricSchema),
    badgeDistribution: z.array(FacultyBadgeMetricSchema),
    totalBadgesAwarded: z.number().int().nonnegative(),
    vivaUsage: FacultyVivaAggregateSchema,
    generatedAt: z.string(),
    demoNotice: z.string().nullable(),
  })
  .strict();
export type FacultyAnalyticsResponse = z.infer<typeof FacultyAnalyticsResponseSchema>;

// ---------- Faculty Syllabus & Scheduling ----------
export const SyllabusCsvRowSchema = z.object({
  subjectCode: z.enum(COURSE_CODES),
  unitNumber: z.coerce.number().int().min(1).max(10),
  unitTitle: z.string().trim().min(2).max(120),
  topicTitle: z.string().trim().min(2).max(120),
  topicSummary: z.string().trim().max(300).optional(),
  glossaryTerms: z.string().trim().max(400).optional(),
});
export type SyllabusCsvRow = z.infer<typeof SyllabusCsvRowSchema>;

export const CsvImportErrorSchema = z.object({
  row: z.number().int().positive(),
  message: z.string(),
});

export const CsvImportResultSchema = z.object({
  importedCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
  errors: z.array(CsvImportErrorSchema),
  addedTopics: z.array(
    z.object({
      subjectCode: z.string(),
      unitId: z.string(),
      topicTitle: z.string(),
    }),
  ),
});
export type CsvImportResult = z.infer<typeof CsvImportResultSchema>;

export const FacultyPromptCreateSchema = z.object({
  subjectCode: z.enum(COURSE_CODES),
  unitId: z.string().trim().min(1).max(60),
  topicId: z.string().trim().min(1).max(80),
  level: PromptLevelSchema,
  promptText: z.string().trim().min(10).max(500),
  durationSeconds: z.number().int().min(30).max(180).default(90),
  referenceKeyPoints: z.array(z.string().trim().min(2).max(160)).min(2).max(6),
  clearReviewFlag: z.boolean().default(true),
});
export type FacultyPromptCreate = z.infer<typeof FacultyPromptCreateSchema>;

export const FacultyVivaQuestionCreateSchema = z.object({
  subjectCode: z.enum(COURSE_CODES),
  unitId: z.string().trim().min(1).max(60),
  topicId: z.string().trim().min(1).max(80),
  level: PromptLevelSchema,
  questionText: z.string().trim().min(10).max(400),
  referenceKeyPoints: z.array(z.string().trim().min(2).max(160)).min(2).max(6),
  clearReviewFlag: z.boolean().default(true),
});
export type FacultyVivaQuestionCreate = z.infer<typeof FacultyVivaQuestionCreateSchema>;

export const ScheduleSessionCreateSchema = z.object({
  title: z.string().trim().min(3).max(140),
  subjectCode: z.enum(COURSE_CODES),
  unitId: z.string().trim().min(1).max(60),
  startsAt: z.string().datetime(),
  durationMinutes: z.number().int().min(15).max(90).default(30),
  hostLabel: z.string().trim().min(2).max(80).default('Faculty Host'),
});
export type ScheduleSessionCreate = z.infer<typeof ScheduleSessionCreateSchema>;

export const LogoUploadResponseSchema = z.object({
  url: z.string().min(1),
  mode: z.enum(['live', 'mock']),
  demoLabel: z.string().nullable(),
});
export type LogoUploadResponse = z.infer<typeof LogoUploadResponseSchema>;

// ---------- My Word Bank ----------
export const WordBankSourceSchema = z.enum(['manual', 'scaffolder', 'feedback', 'viva', 'minutes']);
export type WordBankSource = z.infer<typeof WordBankSourceSchema>;

export const WordBankItemSchema = z.object({
  id: z.string(),
  term: z.string(),
  termNormalized: z.string(),
  subjectCode: z.string(),
  definition: z.string(),
  tamilHint: z.string(),
  exampleSentence: z.string(),
  source: WordBankSourceSchema,
  mastered: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type WordBankItem = z.infer<typeof WordBankItemSchema>;

export const WordBankCreateRequestSchema = z.object({
  term: z.string().trim().min(1).max(80),
  subjectCode: z.string().trim().min(2).max(20).default('EE3251'),
  definition: z.string().trim().max(300).default(''),
  tamilHint: z.string().trim().max(200).default(''),
  exampleSentence: z.string().trim().max(400).default(''),
  source: WordBankSourceSchema.default('manual'),
});
export type WordBankCreateRequest = z.infer<typeof WordBankCreateRequestSchema>;

export const WordBankUpdateRequestSchema = z.object({
  definition: z.string().trim().max(300).optional(),
  tamilHint: z.string().trim().max(200).optional(),
  exampleSentence: z.string().trim().max(400).optional(),
  mastered: z.boolean().optional(),
});
export type WordBankUpdateRequest = z.infer<typeof WordBankUpdateRequestSchema>;

export const WordBankListResponseSchema = z.object({
  items: z.array(WordBankItemSchema),
  total: z.number().int().nonnegative(),
  demoNotice: z.string().nullable(),
});
export type WordBankListResponse = z.infer<typeof WordBankListResponseSchema>;

// ---------- 60-Second Daily Warm-up ----------
export const WarmupPromptResponseSchema = z.object({
  promptId: z.string(),
  subjectCode: z.string(),
  unitId: z.string(),
  level: PromptLevelSchema,
  promptText: z.string(),
  durationSeconds: z.literal(60),
  starterCues: z.array(z.string()).min(2).max(3),
  glossaryTerms: z.array(z.string()),
  recentCountThisWeek: z.number().int().nonnegative(),
  totalCompleted: z.number().int().nonnegative(),
  demoNotice: z.string().nullable(),
});
export type WarmupPromptResponse = z.infer<typeof WarmupPromptResponseSchema>;

export const WarmupSubmitRequestSchema = z.object({
  promptId: z.string().trim().min(1),
  subjectCode: z.string().trim().min(2).max(20),
  answerText: z.string().trim().min(1, 'Speak or type a short answer first.').max(1500),
  durationSeconds: z.number().int().min(1).max(120).default(45),
});
export type WarmupSubmitRequest = z.infer<typeof WarmupSubmitRequestSchema>;

export const WarmupSubmitResponseSchema = z.object({
  clarityScore: z.number().int().min(1).max(5),
  structureScore: z.number().int().min(1).max(5),
  glossaryTermsUsed: z.array(z.string()),
  tips: z.array(z.string()).min(1).max(3),
  recentCountThisWeek: z.number().int().nonnegative(),
  totalCompleted: z.number().int().nonnegative(),
  encouragement: z.string(),
  demoLabel: z.string().nullable(),
});
export type WarmupSubmitResponse = z.infer<typeof WarmupSubmitResponseSchema>;
