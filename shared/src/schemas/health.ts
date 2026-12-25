import { z } from 'zod';

export const ServiceModeSchema = z.enum(['live', 'mock']);
export type ServiceMode = z.infer<typeof ServiceModeSchema>;

export const ServiceStateSchema = z.enum(['ok', 'mock', 'unavailable']);
export type ServiceState = z.infer<typeof ServiceStateSchema>;

export const ServiceNameSchema = z.enum([
  'mongodb',
  'upstash',
  'livekit',
  'groq',
  'bhashini',
  'gemini',
  'email',
  'cloudinary',
]);
export type ServiceName = z.infer<typeof ServiceNameSchema>;

export const ServiceHealthSchema = z.object({
  name: ServiceNameSchema,
  label: z.string(),
  status: ServiceStateSchema,
  mode: ServiceModeSchema,
  optional: z.boolean(),
  message: z.string(),
  demoLabel: z.string().nullable(),
});
export type ServiceHealth = z.infer<typeof ServiceHealthSchema>;

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  app: z.literal('thunivu-server'),
  phase: z.number().int().nonnegative(),
  timestamp: z.string().datetime(),
  environment: z.enum(['development', 'production', 'test']),
  hasMockServices: z.boolean(),
  demoNotice: z.string().nullable(),
  services: z.array(ServiceHealthSchema),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;
