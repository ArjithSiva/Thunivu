import { z } from 'zod';
import { BADGE_IDS } from '../constants/badges.js';
import { CIRCLE_ROLES } from '../constants/socketEvents.js';
import { VivaHistoryItemSchema } from './viva.js';

export const BadgeTypeIdSchema = z.enum(BADGE_IDS);
export type BadgeTypeId = z.infer<typeof BadgeTypeIdSchema>;

export const BadgeSubmissionItemSchema = z.object({
  recipientSessionPeerId: z.string().min(1),
  badgeTypeId: BadgeTypeIdSchema,
});

export const BadgeSubmitPayloadSchema = z.object({
  roomId: z.string().min(1),
  awards: z.array(BadgeSubmissionItemSchema).max(4),
});
export type BadgeSubmitPayload = z.infer<typeof BadgeSubmitPayloadSchema>;

/** Public badge award — explicitly excludes ANY giver identifier. */
export const BadgeAwardPublicSchema = z
  .object({
    badgeTypeId: BadgeTypeIdSchema,
    label_en: z.string(),
    label_ta: z.string(),
    sessionId: z.string(),
    topic: z.string(),
    createdAt: z.string().datetime(),
    nominalAnonymityNote: z.string().nullable().optional(),
  })
  .strict();
export type BadgeAwardPublic = z.infer<typeof BadgeAwardPublicSchema>;

export const BadgeRoundPeerSchema = z.object({
  sessionPeerId: z.string(),
  displayName: z.string(),
  avatar: z.string(),
  role: z.enum(CIRCLE_ROLES),
  suggestedBadgeIds: z.array(BadgeTypeIdSchema),
});
export type BadgeRoundPeer = z.infer<typeof BadgeRoundPeerSchema>;

export const BadgeRoundStartPayloadSchema = z.object({
  roomId: z.string(),
  endsAt: z.number().int(),
  serverNow: z.number().int(),
  durationSeconds: z.number().int().positive(),
  peers: z.array(BadgeRoundPeerSchema),
  isTwoPersonRoom: z.boolean(),
  note: z.string(),
});
export type BadgeRoundStartPayload = z.infer<typeof BadgeRoundStartPayloadSchema>;

export const BadgesRevealPayloadSchema = z.object({
  roomId: z.string(),
  badges: z.array(BadgeAwardPublicSchema),
  note: z.string().nullable(),
});
export type BadgesRevealPayload = z.infer<typeof BadgesRevealPayloadSchema>;

export const TurnEvaluationSchema = z.object({
  turnIndex: z.number().int().nonnegative(),
  roundNumber: z.number().int().positive(),
  role: z.enum(['explainer', 'questioner', 'summarizer', 'participant']),
  text: z.string(),
  wordCount: z.number().int().nonnegative(),
  sentenceCount: z.number().int().nonnegative(),
  avgSentenceLength: z.number().nonnegative(),
  vagueWordsFound: z.array(z.string()),
  indicativeFillersFound: z.array(z.string()),
  connectorsFound: z.array(z.string()),
  glossaryTermsHit: z.array(z.string()),
  hasClosingMarker: z.boolean(),
  clarityScore: z.number().int().min(1).max(5).nullable(),
  structureScore: z.number().int().min(1).max(5).nullable(),
  questionQualityLabel: z.enum(['open_deep', 'clarifying', 'brief_or_closed', 'missing']).nullable(),
  suggestions: z.array(z.string()),
  fillerCaveat: z.string(),
});
export type TurnEvaluation = z.infer<typeof TurnEvaluationSchema>;

export const SessionScorecardSchema = z.object({
  clarityScore: z.number().min(1).max(5).nullable(),
  structureScore: z.number().min(1).max(5).nullable(),
  totalSpeakingSeconds: z.number().int().nonnegative(),
  roleCounts: z.object({
    explainer: z.number().int().nonnegative(),
    questioner: z.number().int().nonnegative(),
    summarizer: z.number().int().nonnegative(),
  }),
  glossaryTermsUsed: z.array(z.string()),
  suggestions: z.array(z.string()),
  mode: z.enum(['rule_based', 'gemini_enriched']),
  demoLabel: z.string().nullable(),
});
export type SessionScorecard = z.infer<typeof SessionScorecardSchema>;

export const SayItAgainRequestSchema = z.object({
  turnIndex: z.number().int().nonnegative().default(0),
  role: z.enum(['explainer', 'summarizer']).default('explainer'),
  revisedText: z
    .string()
    .trim()
    .min(5, 'Write or speak a short improved sentence (at least 5 characters).')
    .max(1500),
});
export type SayItAgainRequest = z.infer<typeof SayItAgainRequestSchema>;

export const SayItAgainResultSchema = z.object({
  before: TurnEvaluationSchema,
  after: TurnEvaluationSchema,
  clarityDelta: z.number(),
  structureDelta: z.number(),
  newGlossaryTerms: z.array(z.string()),
  newConnectors: z.array(z.string()),
  encouragement: z.string(),
});
export type SayItAgainResult = z.infer<typeof SayItAgainResultSchema>;

export const SessionFeedbackResponseSchema = z.object({
  sessionId: z.string(),
  subjectCode: z.string(),
  topic: z.string(),
  isTwoPersonRoom: z.boolean(),
  scorecard: SessionScorecardSchema,
  ownTurns: z.array(TurnEvaluationSchema),
  badgesReceived: z.array(BadgeAwardPublicSchema),
  sayItAgainHistory: z.array(SayItAgainResultSchema),
  demoNotice: z.string().nullable(),
});
export type SessionFeedbackResponse = z.infer<typeof SessionFeedbackResponseSchema>;

export const OwnTranscriptResponseSchema = z.object({
  sessionId: z.string(),
  subjectCode: z.string(),
  turns: z.array(
    z.object({
      roundNumber: z.number().int().positive(),
      role: z.string(),
      text: z.string(),
      durationSeconds: z.number().int().nonnegative(),
      createdAt: z.string(),
    }),
  ),
});
export type OwnTranscriptResponse = z.infer<typeof OwnTranscriptResponseSchema>;

export const BadgeWallItemSchema = z.object({
  badgeTypeId: BadgeTypeIdSchema,
  label_en: z.string(),
  label_ta: z.string(),
  count: z.number().int().nonnegative(),
});
export type BadgeWallItem = z.infer<typeof BadgeWallItemSchema>;

export const SessionHistoryItemSchema = z.object({
  sessionId: z.string(),
  subjectCode: z.string(),
  topic: z.string(),
  clarityScore: z.number().min(1).max(5).nullable(),
  structureScore: z.number().min(1).max(5).nullable(),
  badgesCount: z.number().int().nonnegative(),
  endedAt: z.string(),
});
export type SessionHistoryItem = z.infer<typeof SessionHistoryItemSchema>;

export const HistoryResponseSchema = z.object({
  sessions: z.array(SessionHistoryItemSchema),
  vivaSessions: z.array(VivaHistoryItemSchema).default([]),
  badgeWall: z.array(BadgeWallItemSchema),
  totalBadges: z.number().int().nonnegative(),
  demoNotice: z.string().nullable(),
});
export type HistoryResponse = z.infer<typeof HistoryResponseSchema>;
