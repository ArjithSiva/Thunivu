import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const BadgeAwardMongooseSchema = new Schema(
  {
    sessionId: { type: String, required: true, index: true },
    /** Stored strictly server-side for uniqueness and anti-abuse — NEVER serialized to clients. */
    giverUserId: { type: String, required: true },
    recipientUserId: { type: String, required: true, index: true },
    badgeTypeId: { type: String, required: true },
    topic: { type: String, required: true },
    isTwoPersonRoom: { type: Boolean, default: false },
  },
  { timestamps: true },
);

BadgeAwardMongooseSchema.index(
  { sessionId: 1, giverUserId: 1, recipientUserId: 1 },
  { unique: true },
);

const SayItAgainMongooseSchema = new Schema(
  {
    sessionId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    resultJson: { type: Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);

export type BadgeAwardFields = InferSchemaType<typeof BadgeAwardMongooseSchema>;
export type SayItAgainFields = InferSchemaType<typeof SayItAgainMongooseSchema>;

export const BadgeAwardModel: Model<BadgeAwardFields> =
  (mongoose.models.BadgeAward as Model<BadgeAwardFields> | undefined) ??
  mongoose.model<BadgeAwardFields>('BadgeAward', BadgeAwardMongooseSchema, 'badgeAwards');

export const SayItAgainModel: Model<SayItAgainFields> =
  (mongoose.models.SayItAgain as Model<SayItAgainFields> | undefined) ??
  mongoose.model<SayItAgainFields>('SayItAgain', SayItAgainMongooseSchema, 'sayItAgain');
