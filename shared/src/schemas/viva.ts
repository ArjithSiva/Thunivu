import { z } from 'zod';

export const AI_GENERATED_QUESTION_LABEL = 'AI-generated – verify with your faculty';
export const FACULTY_BANK_LABEL = 'Faculty bank';

export const VivaModeSchema = z.enum(['gentle', 'exam']);
export type VivaMode = z.infer<typeof VivaModeSchema>;

export const VivaDifficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
export type VivaDifficulty = z.infer<typeof VivaDifficultySchema>;

export const VivaMicroFeedbackSchema = z.object({
  clarityScore: z.number().int().min(1).max(5),
  structureScore: z.number().int().min(1).max(5),
  keyPointsHit: z.array(z.string()),
  keyPointsMissed: z.array(z.string()),
  suggestions: z.array(z.string()).min(1).max(4),
  modelAnswerSkeleton: z.string(),
  mode: z.enum(['live', 'mock']),
  demoLabel: z.string().nullable(),
});
export type VivaMicroFeedback = z.infer<typeof VivaMicroFeedbackSchema>;

export const VivaQuestionViewSchema = z.object({
  questionId: z.string(),
  questionText: z.string(),
  isFollowup: z.boolean(),
  followupNumber: z.number().int().min(0).max(2),
  questionNumber: z.number().int().positive(),
  durationSeconds: z.number().int().min(45).max(90),
  isAiGenerated: z.boolean(),
  sourceLabel: z.string(),
  referenceKeyPoints: z.array(z.string()),
});
export type VivaQuestionView = z.infer<typeof VivaQuestionViewSchema>;

export const VivaTurnSchema = z.object({
  seq: z.number().int().nonnegative(),
  questionNumber: z.number().int().positive(),
  questionId: z.string(),
  questionText: z.string(),
  isFollowup: z.boolean(),
  followupNumber: z.number().int().min(0).max(2),
  isAiGenerated: z.boolean(),
  sourceLabel: z.string(),
  referenceKeyPoints: z.array(z.string()),
  answerTranscript: z.string(),
  durationSeconds: z.number().int().nonnegative(),
  retriesCount: z.number().int().nonnegative().default(0),
  feedback: VivaMicroFeedbackSchema.nullable(),
  createdAt: z.string(),
});
export type VivaTurn = z.infer<typeof VivaTurnSchema>;

export const VivaReadinessSummarySchema = z.object({
  strengths: z.array(z.string()).min(1),
  improvements: z.array(z.string()).min(1).max(4),
  avgClarity: z.number().min(1).max(5).nullable(),
  avgStructure: z.number().min(1).max(5).nullable(),
  confidencePre: z.number().int().min(1).max(5),
  confidencePost: z.number().int().min(1).max(5),
  confidenceDelta: z.number().int().min(-4).max(4),
  recommendation: z.string(),
  recommendationAction: z.enum(['circle', 'practice_again']),
  mode: z.enum(['live', 'mock']),
  demoLabel: z.string().nullable(),
});
export type VivaReadinessSummary = z.infer<typeof VivaReadinessSummarySchema>;

export const VivaSessionSchema = z.object({
  id: z.string(),
  subjectCode: z.string(),
  unitId: z.string(),
  topicId: z.string(),
  topicTitle: z.string(),
  difficulty: VivaDifficultySchema,
  mode: VivaModeSchema,
  questionCount: z.number().int().min(1).max(10),
  status: z.enum(['active', 'completed']),
  confidencePre: z.number().int().min(1).max(5),
  confidencePost: z.number().int().min(1).max(5).nullable(),
  startedAt: z.string(),
  endedAt: z.string().nullable(),
  introMessage: z.string(),
  customAbstract: z.string().max(1200).nullable().optional(),
  currentQuestion: VivaQuestionViewSchema.nullable(),
  turns: z.array(VivaTurnSchema),
  summary: VivaReadinessSummarySchema.nullable(),
});
export type VivaSession = z.infer<typeof VivaSessionSchema>;

export const VivaHistoryItemSchema = z.object({
  sessionId: z.string(),
  subjectCode: z.string(),
  unitId: z.string(),
  topicTitle: z.string(),
  difficulty: VivaDifficultySchema,
  mode: VivaModeSchema,
  avgClarity: z.number().min(1).max(5).nullable(),
  avgStructure: z.number().min(1).max(5).nullable(),
  confidencePre: z.number().int().min(1).max(5),
  confidencePost: z.number().int().min(1).max(5).nullable(),
  confidenceDelta: z.number().int().min(-4).max(4).nullable(),
  questionsAnswered: z.number().int().nonnegative(),
  endedAt: z.string(),
});
export type VivaHistoryItem = z.infer<typeof VivaHistoryItemSchema>;

export const VivaStartRequestSchema = z.object({
  subjectCode: z.string().trim().min(2).max(20),
  unitId: z.string().trim().min(2).max(60),
  topicId: z.string().trim().min(2).max(80).optional(),
  customAbstract: z.string().trim().max(1200, 'Keep your lab/project abstract under 1,200 characters.').optional(),
  difficulty: VivaDifficultySchema.default(1),
  mode: VivaModeSchema.default('gentle'),
  questionCount: z.number().int().min(1).max(8).default(5),
  confidencePre: z.number().int().min(1).max(5).default(3),
});
export type VivaStartRequest = z.infer<typeof VivaStartRequestSchema>;

export const VivaAnswerRequestSchema = z.object({
  answerTranscript: z.string().trim().max(2000),
  durationSeconds: z.number().int().min(0).max(180).default(30),
  timedOut: z.boolean().default(false),
});
export type VivaAnswerRequest = z.infer<typeof VivaAnswerRequestSchema>;

export const VivaCompleteRequestSchema = z.object({
  confidencePost: z.number().int().min(1).max(5),
});
export type VivaCompleteRequest = z.infer<typeof VivaCompleteRequestSchema>;

export const VivaAnswerResponseSchema = z.object({
  turn: VivaTurnSchema,
  feedback: VivaMicroFeedbackSchema,
  followupQuestion: VivaQuestionViewSchema.nullable(),
  nextQuestion: VivaQuestionViewSchema.nullable(),
  isSessionQuestionsComplete: z.boolean(),
  timedOutMoveOnMessage: z.string().nullable(),
});
export type VivaAnswerResponse = z.infer<typeof VivaAnswerResponseSchema>;

export const VivaRetryResponseSchema = z.object({
  sessionId: z.string(),
  question: VivaQuestionViewSchema,
  message: z.string(),
});
export type VivaRetryResponse = z.infer<typeof VivaRetryResponseSchema>;

export const VivaHintResponseSchema = z.object({
  hint: z.string(),
  mode: z.enum(['live', 'mock']),
  demoLabel: z.string().nullable(),
});
export type VivaHintResponse = z.infer<typeof VivaHintResponseSchema>;
