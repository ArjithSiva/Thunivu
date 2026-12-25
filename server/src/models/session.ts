import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const SessionParticipantSubSchema = new Schema(
  {
    userId: { type: String, required: true },
    sessionPeerId: { type: String, required: true },
    displayName: { type: String, required: true },
    avatar: { type: String, required: true },
    textOnly: { type: Boolean, default: false },
  },
  { _id: false },
);

const SessionTurnSubSchema = new Schema(
  {
    roundNumber: { type: Number, required: true },
    sessionPeerId: { type: String, required: true },
    userId: { type: String, required: false },
    role: { type: String, required: true },
    text: { type: String, required: true },
    durationSeconds: { type: Number, default: 0 },
    createdAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const SessionMongooseSchema = new Schema(
  {
    roomId: { type: String, required: true, unique: true, index: true },
    mode: { type: String, enum: ['public', 'private'], required: true },
    subjectCode: { type: String, required: true },
    unitId: { type: String, required: true },
    level: { type: Number, enum: [1, 2, 3], default: 1 },
    status: { type: String, enum: ['waiting', 'active', 'ended'], default: 'waiting' },
    endReason: { type: String, default: null },
    participants: { type: [SessionParticipantSubSchema], default: [] },
    turns: { type: [SessionTurnSubSchema], default: [] },
    startedAt: { type: Date, default: () => new Date() },
    endedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

const ReportMongooseSchema = new Schema(
  {
    reportId: { type: String, required: true, unique: true },
    roomId: { type: String, required: true, index: true },
    reporterUserId: { type: String, required: true },
    targetUserId: { type: String, required: false },
    targetSessionPeerId: { type: String, required: true },
    reason: {
      type: String,
      enum: ['harassment', 'inappropriate_language', 'off_topic_disruption', 'safety_concern', 'other'],
      required: true,
    },
    note: { type: String, default: '' },
    status: { type: String, enum: ['open', 'reviewed'], default: 'open' },
  },
  { timestamps: true },
);

export type SessionFields = InferSchemaType<typeof SessionMongooseSchema>;
export type ReportFields = InferSchemaType<typeof ReportMongooseSchema>;

export const SessionModel: Model<SessionFields> =
  (mongoose.models.Session as Model<SessionFields> | undefined) ??
  mongoose.model<SessionFields>('Session', SessionMongooseSchema, 'sessions');

export const ReportModel: Model<ReportFields> =
  (mongoose.models.Report as Model<ReportFields> | undefined) ??
  mongoose.model<ReportFields>('Report', ReportMongooseSchema, 'reports');
