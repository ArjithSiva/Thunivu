import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const GlossaryTermMongoose = new Schema(
  {
    term: { type: String, required: true },
    definition: { type: String, required: true },
    tamilHint: { type: String, required: false },
    needsReview: { type: Boolean, default: true },
  },
  { _id: false },
);

const TopicMongoose = new Schema(
  {
    id: { type: String, required: true },
    unitId: { type: String, required: true },
    subjectCode: { type: String, required: true },
    title: { type: String, required: true },
    summary: { type: String, required: true },
    glossary: { type: [GlossaryTermMongoose], default: [] },
    needsFacultyReview: { type: Boolean, default: true },
  },
  { _id: false },
);

const UnitMongoose = new Schema(
  {
    id: { type: String, required: true },
    subjectCode: { type: String, required: true },
    unitNumber: { type: Number, required: true },
    title: { type: String, required: true },
    topics: { type: [TopicMongoose], default: [] },
    needsFacultyReview: { type: Boolean, default: true },
  },
  { _id: false },
);

const SubjectMongooseSchema = new Schema(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    regulation: { type: String, default: 'Anna University R2021 (placeholder)' },
    needsFacultyReview: { type: Boolean, default: true },
    reviewNote: { type: String, required: false },
    units: { type: [UnitMongoose], default: [] },
  },
  { timestamps: true },
);

const PromptMongooseSchema = new Schema(
  {
    id: { type: String, required: true, unique: true },
    subjectCode: { type: String, required: true, index: true },
    unitId: { type: String, required: true, index: true },
    topicId: { type: String, required: true },
    level: { type: Number, enum: [1, 2, 3], required: true, index: true },
    levelLabel: { type: String, required: true },
    promptText: { type: String, required: true },
    durationSeconds: { type: Number, default: 90 },
    referenceKeyPoints: { type: [String], default: [] },
    source: {
      type: String,
      enum: ['seeded_placeholder', 'faculty_bank', 'ai_generated'],
      default: 'seeded_placeholder',
    },
    needsFacultyReview: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type SubjectFields = InferSchemaType<typeof SubjectMongooseSchema>;
export type PromptFields = InferSchemaType<typeof PromptMongooseSchema>;

export const SubjectModel: Model<SubjectFields> =
  (mongoose.models.Subject as Model<SubjectFields> | undefined) ??
  mongoose.model<SubjectFields>('Subject', SubjectMongooseSchema, 'subjects');

export const PromptModel: Model<PromptFields> =
  (mongoose.models.Prompt as Model<PromptFields> | undefined) ??
  mongoose.model<PromptFields>('Prompt', PromptMongooseSchema, 'prompts');
