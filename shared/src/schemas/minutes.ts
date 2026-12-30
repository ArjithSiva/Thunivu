import { z } from 'zod';
import { COURSE_CODES } from '../constants/courses.js';

/** Default retention for saved Minutes Box summaries (MongoDB TTL on expiresAt). */
export const MINUTES_RETENTION_DAYS = 90;

/** Strict Render single-instance memory caps for ephemeral in-memory audio uploads. */
export const MINUTES_MAX_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB compressed audio per chunk
export const MINUTES_MAX_CHUNK_DURATION_SECONDS = 30;
/** Bounded per-participant cap so a 4-person circle can run a full session without starving peers. */
export const MINUTES_MAX_CHUNKS_PER_PARTICIPANT = 40;
/** Safe total room cap (4 participants × 40 chunks). */
export const MINUTES_MAX_CHUNKS_PER_ROOM = 160;
/** Anonymity floor for faculty-scheduled TalkRoom group summaries. */
export const MINUTES_FACULTY_MIN_PARTICIPANTS = 3;

/** Auto-purge ephemeral chunk transcripts from RAM if finalize is never called. */
export const MINUTES_IDLE_PURGE_MS = 15 * 60 * 1000; // 15 minutes

export const MinutesStatusSchema = z.enum([
  'off',
  'awaiting_consent',
  'active',
  'paused',
  'stopped',
]);
export type MinutesStatus = z.infer<typeof MinutesStatusSchema>;

export const MinutesTranscriptReliabilitySchema = z.enum([
  'ok',
  'low',
  'mixed_uncertain',
]);
export type MinutesTranscriptReliability = z.infer<typeof MinutesTranscriptReliabilitySchema>;

export const MinutesConsentUpdatePayloadSchema = z.object({
  roomId: z.string().min(1),
  consent: z.boolean(),
});
export type MinutesConsentUpdatePayload = z.infer<typeof MinutesConsentUpdatePayloadSchema>;

export const MinutesStopPayloadSchema = z.object({
  roomId: z.string().min(1),
});
export type MinutesStopPayload = z.infer<typeof MinutesStopPayloadSchema>;

/**
 * Public room-level Minutes Box consent state.
 * NEVER contains userId or email — uses sessionPeerId only.
 */
export const MinutesStatePayloadSchema = z
  .object({
    roomId: z.string().min(1),
    status: MinutesStatusSchema,
    consentedPeerIds: z.array(z.string()),
    consentedCount: z.number().int().nonnegative(),
    totalHumans: z.number().int().nonnegative(),
    chunkCount: z.number().int().nonnegative(),
    maxChunks: z.number().int().positive().default(MINUTES_MAX_CHUNKS_PER_ROOM),
    hasPriorChunks: z.boolean(),
    stopBehavior: z.literal('halt_new_keep_prior'),
    stoppedByDisplayName: z.string().nullable(),
    pauseReason: z.string().nullable(),
  })
  .strict();
export type MinutesStatePayload = z.infer<typeof MinutesStatePayloadSchema>;

export const MinutesNewWordSchema = z
  .object({
    term: z.string().min(1).max(80),
    tamilHint: z.string().max(200).default(''),
    context: z.string().max(240).default(''),
  })
  .strict();
export type MinutesNewWord = z.infer<typeof MinutesNewWordSchema>;

/**
 * Per-user private Minutes Box summary.
 * STRICT: zero scores, zero rankings, zero streaks, zero owner/peer identifiers.
 */
export const MinutesSummaryPublicSchema = z
  .object({
    id: z.string().min(1),
    sessionId: z.string().min(1),
    subjectCode: z.enum(COURSE_CODES),
    unitId: z.string().min(1),
    topic: z.string().min(1).max(240),
    scheduledSessionId: z.string().nullable(),
    topicsDiscussed: z.array(z.string().min(1).max(200)).max(8),
    usefulPhrases: z.array(z.string().min(1).max(240)).max(10),
    newWords: z.array(MinutesNewWordSchema).max(12),
    nextPracticeStep: z.string().min(1).max(320),
    transcriptReliability: MinutesTranscriptReliabilitySchema,
    reliabilityNote: z.string().max(320).nullable(),
    isPartial: z.boolean(),
    chunkCount: z.number().int().nonnegative(),
    mode: z.enum(['live', 'mock']),
    demoLabel: z.string().nullable(),
    createdAt: z.string(),
    expiresAt: z.string(),
  })
  .strict();
export type MinutesSummaryPublic = z.infer<typeof MinutesSummaryPublicSchema>;

export const MinutesListResponseSchema = z
  .object({
    items: z.array(MinutesSummaryPublicSchema),
    retentionDays: z.number().int().positive().default(MINUTES_RETENTION_DAYS),
    demoNotice: z.string().nullable(),
  })
  .strict();
export type MinutesListResponse = z.infer<typeof MinutesListResponseSchema>;

/**
 * Faculty-scheduled TalkRoom group summary.
 * STRICT: aggregate only — zero student names, zero pseudonyms, zero userIds, zero rankings/scores.
 */
export const FacultyGroupSummaryPublicSchema = z
  .object({
    id: z.string().min(1),
    scheduledSessionId: z.string().min(1),
    subjectCode: z.enum(COURSE_CODES),
    unitId: z.string().min(1),
    topic: z.string().min(1).max(240),
    participantCount: z.number().int().min(MINUTES_FACULTY_MIN_PARTICIPANTS),
    topicsDiscussed: z.array(z.string().min(1).max(200)).max(8),
    commonUsefulPhrases: z.array(z.string().min(1).max(240)).max(10),
    sharedNewWords: z.array(MinutesNewWordSchema).max(12),
    suggestedClassNextStep: z.string().min(1).max(320),
    transcriptReliability: MinutesTranscriptReliabilitySchema,
    reliabilityNote: z.string().max(320).nullable(),
    isPartial: z.boolean(),
    mode: z.enum(['live', 'mock']),
    demoLabel: z.string().nullable(),
    createdAt: z.string(),
    expiresAt: z.string(),
  })
  .strict();
export type FacultyGroupSummaryPublic = z.infer<typeof FacultyGroupSummaryPublicSchema>;

export const FacultyGroupSummaryListResponseSchema = z
  .object({
    items: z.array(FacultyGroupSummaryPublicSchema),
    retentionDays: z.number().int().positive().default(MINUTES_RETENTION_DAYS),
    demoNotice: z.string().nullable(),
  })
  .strict();
export type FacultyGroupSummaryListResponse = z.infer<
  typeof FacultyGroupSummaryListResponseSchema
>;
