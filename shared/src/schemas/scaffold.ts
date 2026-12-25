import { z } from 'zod';
import { COURSE_CODES } from '../constants/courses.js';

/**
 * NOTE: Whisper and browser speech recognition may silently drop disfluencies ("uh", "um").
 * Any filler counts computed from STT output are indicative only, never exact.
 */
export const SttResponseSchema = z.object({
  text: z.string(),
  language: z.enum(['en', 'ta']),
  provider: z.enum(['groq', 'bhashini', 'mock']),
  mode: z.enum(['live', 'mock']),
  demoLabel: z.string().nullable(),
  /** True when the audio clip was processed strictly in memory and discarded. */
  audioDiscarded: z.literal(true),
  fillerCaveat: z.string().default('STT engines may drop "uh"/"um"; filler counts are indicative only.'),
});
export type SttResponse = z.infer<typeof SttResponseSchema>;

export const ScaffoldRequestSchema = z.object({
  tamilText: z
    .string()
    .trim()
    .min(2, 'Type or record a short thought in Tamil or Tanglish.')
    .max(1000, 'Keep your thought concise (under 1000 characters).'),
  subjectCode: z.enum(COURSE_CODES).optional(),
  unitTitle: z.string().trim().max(160).optional(),
  topicTitle: z.string().trim().max(160).optional(),
  glossaryTerms: z.array(z.string().min(1)).max(20).optional(),
});
export type ScaffoldRequest = z.infer<typeof ScaffoldRequestSchema>;

/** Exact fixed JSON keys validated from Gemini (and mock fallback). */
export const ScaffoldCoreSchema = z.object({
  outline: z.array(z.string().min(1)).min(3).max(5),
  key_terms: z.array(z.string().min(1)).min(3).max(10),
  sentence_starters: z.array(z.string().min(1)).min(3).max(7),
  /** Draft Tamil gloss — review with a native speaker before pilot. */
  tamil_gloss: z.string().min(1),
});
export type ScaffoldCore = z.infer<typeof ScaffoldCoreSchema>;

export const ScaffoldResponseSchema = ScaffoldCoreSchema.extend({
  mode: z.enum(['live', 'mock']),
  modelUsed: z.string(),
  demoLabel: z.string().nullable(),
  tamilNeedsNativeReview: z.boolean().default(false),
});
export type ScaffoldResponse = z.infer<typeof ScaffoldResponseSchema>;
