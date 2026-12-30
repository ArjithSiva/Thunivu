import { z } from 'zod';
import { COURSE_CODES } from '../constants/courses.js';
import { CIRCLE_ROLES } from '../constants/socketEvents.js';
import { PromptLevelSchema } from './syllabus.js';

export const CircleRoleSchema = z.enum(CIRCLE_ROLES);

/** Public peer view inside a room — NEVER contains userId or email. */
export const RoomParticipantSchema = z.object({
  sessionPeerId: z.string().min(1),
  displayName: z.string().min(1),
  avatar: z.string().min(1),
  role: CircleRoleSchema.optional(),
  isBot: z.boolean().default(false),
  connected: z.boolean().default(true),
  textOnly: z.boolean().default(false),
});
export type RoomParticipant = z.infer<typeof RoomParticipantSchema>;

export const QueueJoinPayloadSchema = z.object({
  subjectCode: z.enum(COURSE_CODES),
  unitId: z.string().min(1),
  level: PromptLevelSchema.default(1),
  schoolMedium: z.enum(['tamil', 'english', 'other', 'any']).default('any'),
  textOnly: z.boolean().default(false),
  useRealName: z.boolean().default(false),
  /** Optional non-production shortcut for fast automated tests. Ignored in production. */
  testFastTimers: z.boolean().optional(),
});
export type QueueJoinPayload = z.infer<typeof QueueJoinPayloadSchema>;

export const QueueStatusPayloadSchema = z.object({
  status: z.enum(['waiting', 'two_person_offer', 'matched', 'cancelled', 'error']),
  queueKey: z.string().optional(),
  position: z.number().int().min(0).optional(),
  waitingCount: z.number().int().min(0).optional(),
  offerTwoPerson: z.boolean().default(false),
  message: z.string().optional(),
  roomId: z.string().optional(),
});
export type QueueStatusPayload = z.infer<typeof QueueStatusPayloadSchema>;

export const TimerSyncPayloadSchema = z.object({
  roomId: z.string(),
  endsAt: z.number().int(),
  serverNow: z.number().int(),
  durationSeconds: z.number().int().positive(),
  lowTimeWarningSeconds: z.number().int().nonnegative().default(20),
});
export type TimerSyncPayload = z.infer<typeof TimerSyncPayloadSchema>;

export const TranscriptEntrySchema = z.object({
  id: z.string(),
  /** Stable turn identifier so finalized Whisper STT replaces interim captions in place. */
  turnId: z.string().optional(),
  isInterim: z.boolean().default(false),
  roundNumber: z.number().int().positive(),
  sessionPeerId: z.string(),
  speakerName: z.string(),
  role: CircleRoleSchema.or(z.literal('guide')),
  text: z.string(),
  isBot: z.boolean().default(false),
  createdAt: z.number().int(),
});
export type TranscriptEntry = z.infer<typeof TranscriptEntrySchema>;

export const RoomSnapshotSchema = z.object({
  roomId: z.string(),
  mode: z.enum(['public', 'private']),
  joinCode: z.string().nullable().optional(),
  subjectCode: z.enum(COURSE_CODES),
  unitId: z.string(),
  level: PromptLevelSchema,
  status: z.enum(['waiting', 'active', 'ended']),
  endReason: z
    .enum(['completed', 'only_one_remaining', 'manual_close'])
    .nullable()
    .optional(),
  currentRound: z.number().int().nonnegative(),
  totalRounds: z.number().int().positive(),
  activeTurnRole: z.enum(['explainer', 'questioner', 'summarizer']).nullable(),
  activeSpeakerPeerId: z.string().nullable(),
  promptId: z.string().nullable(),
  promptText: z.string().nullable(),
  yourSessionPeerId: z.string(),
  participants: z.array(RoomParticipantSchema),
  malarIsSummarizer: z.boolean().default(false),
  isLastRound: z.boolean().default(false),
  timer: TimerSyncPayloadSchema.nullable(),
  transcript: z.array(TranscriptEntrySchema),
  demoNotice: z.string().nullable().optional(),
});
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;

export const TranscriptUpdatePayloadSchema = z.object({
  roomId: z.string().min(1),
  text: z.string().trim().min(1).max(1500),
  turnId: z.string().min(1).max(80).optional(),
  isInterim: z.boolean().optional(),
});
export type TranscriptUpdatePayload = z.infer<typeof TranscriptUpdatePayloadSchema>;

export const TurnEndRequestSchema = z.object({
  roomId: z.string().min(1),
  text: z.string().trim().max(1500).optional(),
});

export const PeerLeftPayloadSchema = z.object({
  roomId: z.string(),
  sessionPeerId: z.string(),
  displayName: z.string(),
  permanent: z.boolean(),
  malarIsSummarizer: z.boolean(),
  remainingHumans: z.number().int().nonnegative(),
  message: z.string(),
});
export type PeerLeftPayload = z.infer<typeof PeerLeftPayloadSchema>;

export const PrivateRoomCreateSchema = z.object({
  subjectCode: z.enum(COURSE_CODES),
  unitId: z.string().min(1),
  level: PromptLevelSchema.default(1),
  textOnly: z.boolean().default(false),
  useRealName: z.boolean().default(false),
  scheduledSessionId: z.string().trim().min(1).max(80).optional(),
});
export type PrivateRoomCreate = z.infer<typeof PrivateRoomCreateSchema>;

export const PrivateRoomJoinSchema = z.object({
  joinCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{6}$/, 'Enter the 6-character room code.'),
  textOnly: z.boolean().default(false),
  useRealName: z.boolean().default(false),
});
export type PrivateRoomJoin = z.infer<typeof PrivateRoomJoinSchema>;

export const LiveKitTokenResponseSchema = z.object({
  mode: z.enum(['live', 'mock']),
  roomId: z.string(),
  identity: z.string(),
  displayName: z.string(),
  token: z.string().nullable(),
  url: z.string().nullable(),
  audioOnly: z.literal(true),
  recorded: z.literal(false),
  demoLabel: z.string().nullable(),
  message: z.string(),
});
export type LiveKitTokenResponse = z.infer<typeof LiveKitTokenResponseSchema>;

export const ReportReasonSchema = z.enum([
  'harassment',
  'inappropriate_language',
  'off_topic_disruption',
  'safety_concern',
  'other',
]);
export type ReportReason = z.infer<typeof ReportReasonSchema>;

export const CreateReportRequestSchema = z.object({
  targetSessionPeerId: z.string().min(1),
  reason: ReportReasonSchema,
  note: z.string().trim().max(400).optional(),
});
export type CreateReportRequest = z.infer<typeof CreateReportRequestSchema>;
