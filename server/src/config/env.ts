import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverEnvPath = path.resolve(__dirname, '../../.env');

// Load server/.env only; never load client env or print values.
dotenv.config({ path: serverEnvPath, quiet: true });

const optionalString = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().min(1).optional(),
);

const optionalUrl = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().url().optional(),
);

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),

  JWT_SECRET: optionalString,
  FACULTY_INVITE_CODE: optionalString,

  MONGODB_URI: optionalString,
  MONGO_DB_NAME: z.string().min(1).default('thunivu'),

  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalString,

  LIVEKIT_URL: optionalUrl,
  LIVEKIT_API_KEY: optionalString,
  LIVEKIT_API_SECRET: optionalString,

  GEMINI_API_KEY: optionalString,
  GEMINI_MODEL: z.string().min(1).default('gemini-3.8-flash'),
  GEMINI_FALLBACK_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),

  GROQ_API_KEY: optionalString,

  BHASHINI_USER_ID: optionalString,
  BHASHINI_API_KEY: optionalString,

  MAIL_PROVIDER: z.string().min(1).default('resend'),
  RESEND_API_KEY: optionalString,
  MAIL_FROM: optionalString,

  CLOUDINARY_CLOUD_NAME: optionalString,
  CLOUDINARY_API_KEY: optionalString,
  CLOUDINARY_API_SECRET: optionalString,
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function parseEnv(raw: NodeJS.ProcessEnv): AppEnv {
  const result = EnvSchema.safeParse(raw);
  if (!result.success) {
    const invalidKeys = result.error.issues.map((issue) => issue.path.join('.') || 'unknown');
    throw new Error(`Invalid server environment configuration for keys: ${invalidKeys.join(', ')}`);
  }
  return result.data;
}

export const env: AppEnv = parseEnv(process.env);
