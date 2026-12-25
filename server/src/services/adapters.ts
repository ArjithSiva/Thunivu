import type { ServiceHealth, ServiceName } from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import type { ServiceAdapter } from './types.js';

const DEMO_LABEL = 'Demo response';

function createConfiguredAdapter(config: {
  name: ServiceName;
  label: string;
  optional: boolean;
  configured: boolean;
  liveMessage: string;
  mockMessage: string;
}): ServiceAdapter {
  return {
    name: config.name,
    label: config.label,
    optional: config.optional,
    isConfigured: () => config.configured,
    async checkHealth(): Promise<ServiceHealth> {
      if (config.configured) {
        return {
          name: config.name,
          label: config.label,
          status: 'ok',
          mode: 'live',
          optional: config.optional,
          message: config.liveMessage,
          demoLabel: null,
        };
      }
      return {
        name: config.name,
        label: config.label,
        status: 'mock',
        mode: 'mock',
        optional: config.optional,
        message: config.mockMessage,
        demoLabel: DEMO_LABEL,
      };
    },
  };
}

export function createServiceAdapters(appEnv: AppEnv): ServiceAdapter[] {
  return [
    createConfiguredAdapter({
      name: 'mongodb',
      label: 'MongoDB Atlas',
      optional: false,
      configured: Boolean(appEnv.MONGODB_URI),
      liveMessage: `Configured for database "${appEnv.MONGO_DB_NAME}" (connection verified in Phase 1).`,
      mockMessage: 'MONGODB_URI not set — running with mock in-memory adapter.',
    }),
    createConfiguredAdapter({
      name: 'upstash',
      label: 'Upstash Redis',
      optional: true,
      configured: Boolean(appEnv.UPSTASH_REDIS_REST_URL && appEnv.UPSTASH_REDIS_REST_TOKEN),
      liveMessage: 'REST credentials configured.',
      mockMessage: 'Upstash credentials not set — using local mock queue/rate-limit adapter.',
    }),
    createConfiguredAdapter({
      name: 'livekit',
      label: 'LiveKit Audio',
      optional: true,
      configured: Boolean(appEnv.LIVEKIT_URL && appEnv.LIVEKIT_API_KEY && appEnv.LIVEKIT_API_SECRET),
      liveMessage: 'LiveKit audio room credentials configured.',
      mockMessage: 'LiveKit credentials not set — using mock audio room token adapter.',
    }),
    createConfiguredAdapter({
      name: 'groq',
      label: 'Groq Whisper STT',
      optional: true,
      configured: Boolean(appEnv.GROQ_API_KEY),
      liveMessage: 'Groq STT key configured (whisper-large-v3-turbo / whisper-large-v3).',
      mockMessage: 'GROQ_API_KEY not set — using mock transcription adapter.',
    }),
    createConfiguredAdapter({
      name: 'bhashini',
      label: 'Bhashini Tamil STT',
      optional: true,
      configured: Boolean(appEnv.BHASHINI_USER_ID && appEnv.BHASHINI_API_KEY),
      liveMessage: 'Optional Bhashini credentials configured.',
      mockMessage: 'Optional Bhashini keys not set — Tamil STT falls back to Groq/mock.',
    }),
    createConfiguredAdapter({
      name: 'gemini',
      label: 'Gemini AI',
      optional: true,
      configured: Boolean(appEnv.GEMINI_API_KEY),
      liveMessage: `Gemini key configured (primary: ${appEnv.GEMINI_MODEL}, fallback: ${appEnv.GEMINI_FALLBACK_MODEL}).`,
      mockMessage: 'GEMINI_API_KEY not set — using structured mock AI adapter.',
    }),
    createConfiguredAdapter({
      name: 'email',
      label: 'Email (Resend)',
      optional: true,
      configured: Boolean(appEnv.RESEND_API_KEY && appEnv.MAIL_FROM),
      liveMessage: `Email provider (${appEnv.MAIL_PROVIDER}) configured.`,
      mockMessage: 'Resend credentials not set — emails logged as mocked no-op.',
    }),
    createConfiguredAdapter({
      name: 'cloudinary',
      label: 'Cloudinary Uploads',
      optional: true,
      configured: Boolean(
        appEnv.CLOUDINARY_CLOUD_NAME && appEnv.CLOUDINARY_API_KEY && appEnv.CLOUDINARY_API_SECRET,
      ),
      liveMessage: 'Cloudinary credentials configured for faculty uploads.',
      mockMessage: 'Cloudinary credentials not set — using mock upload adapter.',
    }),
  ];
}
