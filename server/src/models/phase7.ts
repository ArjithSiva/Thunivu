import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const WordBankEntryMongooseSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    term: { type: String, required: true },
    termNormalized: { type: String, required: true },
    subjectCode: { type: String, required: true, index: true },
    definition: { type: String, default: '' },
    tamilHint: { type: String, default: '' },
    exampleSentence: { type: String, default: '' },
    source: {
      type: String,
      enum: ['manual', 'scaffolder', 'feedback', 'viva'],
      default: 'manual',
    },
    mastered: { type: Boolean, default: false },
  },
  { timestamps: true },
);

WordBankEntryMongooseSchema.index({ userId: 1, termNormalized: 1 }, { unique: true });

const WarmupRecordMongooseSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    promptId: { type: String, required: true },
    subjectCode: { type: String, required: true },
    answerText: { type: String, required: true },
    durationSeconds: { type: Number, required: true },
    clarityScore: { type: Number, min: 1, max: 5, required: true },
    structureScore: { type: Number, min: 1, max: 5, required: true },
    completedAt: { type: String, required: true },
  },
  { timestamps: true },
);

export type WordBankEntryFields = InferSchemaType<typeof WordBankEntryMongooseSchema>;
export type WarmupRecordFields = InferSchemaType<typeof WarmupRecordMongooseSchema>;

export const WordBankEntryModel: Model<WordBankEntryFields> =
  (mongoose.models.WordBankEntry as Model<WordBankEntryFields> | undefined) ??
  mongoose.model<WordBankEntryFields>('WordBankEntry', WordBankEntryMongooseSchema, 'wordBank');

export const WarmupRecordModel: Model<WarmupRecordFields> =
  (mongoose.models.WarmupRecord as Model<WarmupRecordFields> | undefined) ??
  mongoose.model<WarmupRecordFields>('WarmupRecord', WarmupRecordMongooseSchema, 'warmupRecords');
