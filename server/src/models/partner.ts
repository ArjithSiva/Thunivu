import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

const PartnerRequestMongooseSchema = new Schema(
  {
    fromUserId: { type: String, required: true, index: true },
    toUserId: { type: String, required: true, index: true },
    sharedSubject: { type: String, required: true, default: 'EE3251' },
    createdAtIso: { type: String, required: true },
  },
  { timestamps: true },
);

PartnerRequestMongooseSchema.index({ fromUserId: 1, toUserId: 1 }, { unique: true });

export type PartnerRequestFields = InferSchemaType<typeof PartnerRequestMongooseSchema>;

export const PartnerRequestModel: Model<PartnerRequestFields> =
  (mongoose.models.PartnerRequest as Model<PartnerRequestFields> | undefined) ??
  mongoose.model<PartnerRequestFields>('PartnerRequest', PartnerRequestMongooseSchema, 'partnerRequests');
