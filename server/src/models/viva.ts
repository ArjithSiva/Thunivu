import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const VivaSessionMongooseSchema = new Schema(
  {
    sessionId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    subjectCode: { type: String, required: true },
    unitId: { type: String, required: true },
    topicId: { type: String, required: true },
    topicTitle: { type: String, required: true },
    difficulty: { type: Number, enum: [1, 2, 3], required: true },
    mode: { type: String, enum: ['gentle', 'exam'], required: true },
    questionCount: { type: Number, required: true, default: 5 },
    status: { type: String, enum: ['active', 'completed'], required: true, default: 'active' },
    confidencePre: { type: Number, min: 1, max: 5, required: true },
    confidencePost: { type: Number, min: 1, max: 5, default: null },
    startedAt: { type: String, required: true },
    endedAt: { type: String, default: null },
    introMessage: { type: String, required: true },
    customAbstract: { type: String, default: null },
    currentQuestionJson: { type: Schema.Types.Mixed, default: null },
    askedQuestionIds: { type: [String], default: [] },
    summaryJson: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

const VivaTurnMongooseSchema = new Schema(
  {
    sessionId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    seq: { type: Number, required: true },
    questionNumber: { type: Number, required: true },
    questionId: { type: String, required: true },
    questionText: { type: String, required: true },
    isFollowup: { type: Boolean, required: true, default: false },
    followupNumber: { type: Number, required: true, default: 0 },
    isAiGenerated: { type: Boolean, required: true, default: false },
    sourceLabel: { type: String, required: true },
    referenceKeyPoints: { type: [String], default: [] },
    answerTranscript: { type: String, default: '' },
    durationSeconds: { type: Number, required: true, default: 0 },
    retriesCount: { type: Number, required: true, default: 0 },
    feedbackJson: { type: Schema.Types.Mixed, default: null },
    createdAtIso: { type: String, required: true },
  },
  { timestamps: true },
);

VivaTurnMongooseSchema.index({ sessionId: 1, seq: 1 });

export type VivaSessionFields = InferSchemaType<typeof VivaSessionMongooseSchema>;
export type VivaTurnFields = InferSchemaType<typeof VivaTurnMongooseSchema>;

export const VivaSessionModel: Model<VivaSessionFields> =
  (mongoose.models.VivaSession as Model<VivaSessionFields> | undefined) ??
  mongoose.model<VivaSessionFields>('VivaSession', VivaSessionMongooseSchema, 'vivaSessions');

export const VivaTurnModel: Model<VivaTurnFields> =
  (mongoose.models.VivaTurn as Model<VivaTurnFields> | undefined) ??
  mongoose.model<VivaTurnFields>('VivaTurn', VivaTurnMongooseSchema, 'vivaTurns');
