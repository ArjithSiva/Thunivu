import { z } from 'zod';

/**
 * Public mutual Practice Partner entry.
 * STRICT PRIVACY: Exposes ONLY opaque partnerId, pseudonym, avatar, and sharedSubject.
 * ZERO real names, emails, or phone numbers ever leave the server.
 */
export const PracticePartnerPublicSchema = z
  .object({
    partnerId: z.string().min(1),
    pseudonym: z.string().min(1),
    avatar: z.string().min(1),
    sharedSubject: z.string().min(1),
  })
  .strict();
export type PracticePartnerPublic = z.infer<typeof PracticePartnerPublicSchema>;

export const PartnerRequestBodySchema = z.object({
  targetPseudonym: z.string().trim().min(2).max(40),
  sharedSubject: z.string().trim().min(2).max(20).default('EE3251'),
});
export type PartnerRequestBody = z.infer<typeof PartnerRequestBodySchema>;

export const PartnerRequestResponseSchema = z.object({
  ok: z.literal(true),
  /** Always returns generic 'recorded' so one-sided requests never leak status. */
  status: z.literal('recorded'),
  message: z.string(),
});
export type PartnerRequestResponse = z.infer<typeof PartnerRequestResponseSchema>;

export const PartnersListResponseSchema = z.object({
  partners: z.array(PracticePartnerPublicSchema),
  demoNotice: z.string().nullable(),
});
export type PartnersListResponse = z.infer<typeof PartnersListResponseSchema>;
