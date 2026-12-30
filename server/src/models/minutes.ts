import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { MINUTES_FACULTY_MIN_PARTICIPANTS } from '@thunivu/shared';

const MinutesNewWordSubSchema = new Schema(
  {
    term: { type: String, required: true },
    tamilHint: { type: String, default: '' },
    context: { type: String, default: '' },
  },
  { _id: false },
);

/**
 * Per-user independent Minutes Box summary.
 * Each consenting participant receives their own document so deleting one copy
 * (or running DPDP account deletion) never affects another participant's copy.
 */
const MinutesSummaryMongooseSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    sessionId: { type: String, required: true, index: true },
    ownerUserId: { type: String, required: true, index: true },
    subjectCode: { type: String, required: true },
    unitId: { type: String, required: true },
    topic: { type: String, required: true },
    scheduledSessionId: { type: String, default: null },
    topicsDiscussed: { type: [String], default: [] },
    usefulPhrases: { type: [String], default: [] },
    newWords: { type: [MinutesNewWordSubSchema], default: [] },
    nextPracticeStep: { type: String, required: true },
    transcriptReliability: {
      type: String,
      enum: ['ok', 'low', 'mixed_uncertain'],
      default: 'ok',
    },
    reliabilityNote: { type: String, default: null },
    isPartial: { type: Boolean, default: false },
    chunkCount: { type: Number, default: 0 },
    mode: { type: String, enum: ['live', 'mock'], default: 'mock' },
    demoLabel: { type: String, default: null },
    createdAt: { type: Date, default: () => new Date() },
    /** Automatic 90-day retention expiration via MongoDB TTL index. */
    expiresAt: { type: Date, required: true },
  },
  { timestamps: false },
);

MinutesSummaryMongooseSchema.index({ sessionId: 1, ownerUserId: 1 }, { unique: true });
MinutesSummaryMongooseSchema.index({ ownerUserId: 1, createdAt: -1 });
MinutesSummaryMongooseSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

/**
 * Aggregate-only group summary for faculty-scheduled TalkRooms.
 * Zero student names, zero pseudonyms, zero userIds, zero scores or rankings.
 */
const FacultyGroupSummaryMongooseSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    sessionId: { type: String, required: true, unique: true, index: true },
    scheduledSessionId: { type: String, required: true, index: true },
    subjectCode: { type: String, required: true, index: true },
    unitId: { type: String, required: true },
    topic: { type: String, required: true },
    participantCount: { type: Number, required: true, min: MINUTES_FACULTY_MIN_PARTICIPANTS },
    topicsDiscussed: { type: [String], default: [] },
    commonUsefulPhrases: { type: [String], default: [] },
    sharedNewWords: { type: [MinutesNewWordSubSchema], default: [] },
    suggestedClassNextStep: { type: String, required: true },
    transcriptReliability: {
      type: String,
      enum: ['ok', 'low', 'mixed_uncertain'],
      default: 'ok',
    },
    reliabilityNote: { type: String, default: null },
    isPartial: { type: Boolean, default: false },
    mode: { type: String, enum: ['live', 'mock'], default: 'mock' },
    demoLabel: { type: String, default: null },
    createdAt: { type: Date, default: () => new Date() },
    /** Automatic 90-day retention expiration via MongoDB TTL index. */
    expiresAt: { type: Date, required: true },
  },
  { timestamps: false },
);

FacultyGroupSummaryMongooseSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type MinutesSummaryFields = InferSchemaType<typeof MinutesSummaryMongooseSchema>;
export type FacultyGroupSummaryFields = InferSchemaType<typeof FacultyGroupSummaryMongooseSchema>;

export const MinutesSummaryModel: Model<MinutesSummaryFields> =
  (mongoose.models.MinutesSummary as Model<MinutesSummaryFields> | undefined) ??
  mongoose.model<MinutesSummaryFields>(
    'MinutesSummary',
    MinutesSummaryMongooseSchema,
    'minutesSummaries',
  );

export const FacultyGroupSummaryModel: Model<FacultyGroupSummaryFields> =
  (mongoose.models.FacultyGroupSummary as Model<FacultyGroupSummaryFields> | undefined) ??
  mongoose.model<FacultyGroupSummaryFields>(
    'FacultyGroupSummary',
    FacultyGroupSummaryMongooseSchema,
    'facultyGroupSummaries',
  );
