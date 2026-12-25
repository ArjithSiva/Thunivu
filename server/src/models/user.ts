import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const UserSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['student', 'faculty', 'admin'], default: 'student', required: true },
    emailVerified: { type: Boolean, default: false },
    verifyTokenHash: { type: String, default: null },
    resetTokenHash: { type: String, default: null },
    resetTokenExpiresAt: { type: Date, default: null },
    profile: {
      name: { type: String, required: true, trim: true },
      college: { type: String, required: true, trim: true },
      department: { type: String, required: true, trim: true },
      semester: { type: Number, required: true, min: 1, max: 8, default: 1 },
      schoolMedium: { type: String, enum: ['tamil', 'english', 'other'], default: 'tamil' },
      displayMode: { type: String, enum: ['pseudonym', 'real_name'], default: 'pseudonym' },
      enrolledSubjects: { type: [String], default: [] },
    },
    pseudonym: { type: String, required: true, unique: true, trim: true },
    avatar: { type: String, required: true, default: 'circuit' },
    consents: {
      isAdultConfirmed: { type: Boolean, required: true, default: false },
      audioProcessing: { type: Boolean, required: true, default: false },
      analytics: { type: Boolean, required: true, default: false },
      transparencyAcknowledged: { type: Boolean, required: true, default: false },
      updatedAt: { type: Date, default: () => new Date() },
    },
    baselineConfidence: { type: Number, min: 1, max: 5, default: null },
    onboardingComplete: { type: Boolean, default: false },
  },
  { timestamps: true },
);

export type UserFields = InferSchemaType<typeof UserSchema>;
export type UserDocument = UserFields & {
  _id: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
};

export const UserModel: Model<UserFields> =
  (mongoose.models.User as Model<UserFields> | undefined) ??
  mongoose.model<UserFields>('User', UserSchema, 'users');
