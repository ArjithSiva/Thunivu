import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import type { ApiError } from '@thunivu/shared';
import type { AppEnv } from './config/env.js';
import { createAuthRouter } from './routes/auth.js';
import { createFacultyRouter } from './routes/faculty.js';
import { createHealthRouter } from './routes/health.js';
import { createMinutesRouter } from './routes/minutes.js';
import { createPartnersRouter } from './routes/partners.js';
import { createRoomsRouter } from './routes/rooms.js';
import { createScaffolderRouter } from './routes/scaffolder.js';
import { createHistoryRouter, createSessionsRouter } from './routes/sessions.js';
import { createSttRouter } from './routes/stt.js';
import { createSyllabusRouter } from './routes/syllabus.js';
import { createVivaRouter } from './routes/viva.js';
import { createWarmupRouter } from './routes/warmup.js';
import { createWordBankRouter } from './routes/wordBank.js';
import { RoomManager } from './rooms/roomManager.js';
import { createCloudinaryService, type CloudinaryService } from './services/cloudinary.js';
import { createEmailService, type EmailService } from './services/email.js';
import { createFeedbackService, type FeedbackService } from './services/feedback.js';
import { createServiceRegistry, type ServiceRegistry } from './services/index.js';
import { createLiveKitService, type LiveKitService } from './services/livekit.js';
import { createMinutesSummaryService, type MinutesSummaryService } from './services/minutes.js';
import {
  InMemoryMinutesStore,
  MongoMinutesStore,
  type MinutesStore,
} from './services/minutesStore.js';
import {
  InMemoryPartnerStore,
  MongoPartnerStore,
  type PartnerStore,
} from './services/partnerStore.js';
import { createRedisAdapter, type RedisAdapter } from './services/redis.js';
import { createScaffolderService, type ScaffolderService } from './services/scaffolder.js';
import { createSttService, type SttService } from './services/stt.js';
import {
  InMemorySessionStore,
  MongoSessionStore,
  type SessionStore,
} from './services/sessionStore.js';
import {
  InMemorySyllabusStore,
  MongoSyllabusStore,
  type SyllabusStore,
} from './services/syllabusStore.js';
import { InMemoryUserStore, MongoUserStore, type UserStore } from './services/userStore.js';
import { createVivaService, type VivaService } from './services/viva.js';
import { InMemoryVivaStore, MongoVivaStore, type VivaStore } from './services/vivaStore.js';
import {
  InMemoryWarmupStore,
  MongoWarmupStore,
  type WarmupStore,
} from './services/warmupStore.js';
import {
  InMemoryWordBankStore,
  MongoWordBankStore,
  type WordBankStore,
} from './services/wordBankStore.js';

export interface AppDependencies {
  registry?: ServiceRegistry;
  userStore?: UserStore;
  syllabusStore?: SyllabusStore;
  sessionStore?: SessionStore;
  vivaStore?: VivaStore;
  wordBankStore?: WordBankStore;
  warmupStore?: WarmupStore;
  partnerStore?: PartnerStore;
  minutesStore?: MinutesStore;
  minutesService?: MinutesSummaryService;
  cloudinaryService?: CloudinaryService;
  liveKitService?: LiveKitService;
  redis?: RedisAdapter;
  sttService?: SttService;
  scaffolderService?: ScaffolderService;
  feedbackService?: FeedbackService;
  vivaService?: VivaService;
  roomManager?: RoomManager;
  emailService?: EmailService;
}

export function createApp(appEnv: AppEnv, deps: AppDependencies = {}) {
  const app = express();
  const services = deps.registry ?? createServiceRegistry(appEnv);
  const redis = deps.redis ?? createRedisAdapter(appEnv);
  const sttService = deps.sttService ?? createSttService(appEnv);
  const scaffolderService = deps.scaffolderService ?? createScaffolderService(appEnv);
  const feedbackService = deps.feedbackService ?? createFeedbackService(appEnv);
  const cloudinaryService = deps.cloudinaryService ?? createCloudinaryService(appEnv);
  const userStore =
    deps.userStore ?? (appEnv.MONGODB_URI ? new MongoUserStore() : new InMemoryUserStore());
  const syllabusStore =
    deps.syllabusStore ??
    (appEnv.MONGODB_URI ? new MongoSyllabusStore() : new InMemorySyllabusStore());
  const vivaService =
    deps.vivaService ?? createVivaService(appEnv, { syllabusStore });
  const sessionStore =
    deps.sessionStore ?? (appEnv.MONGODB_URI ? new MongoSessionStore() : new InMemorySessionStore());
  const vivaStore =
    deps.vivaStore ?? (appEnv.MONGODB_URI ? new MongoVivaStore() : new InMemoryVivaStore());
  const wordBankStore =
    deps.wordBankStore ??
    (appEnv.MONGODB_URI ? new MongoWordBankStore() : new InMemoryWordBankStore());
  const warmupStore =
    deps.warmupStore ??
    (appEnv.MONGODB_URI ? new MongoWarmupStore() : new InMemoryWarmupStore());
  const partnerStore =
    deps.partnerStore ??
    (appEnv.MONGODB_URI ? new MongoPartnerStore() : new InMemoryPartnerStore());
  const minutesStore =
    deps.minutesStore ??
    (appEnv.MONGODB_URI ? new MongoMinutesStore() : new InMemoryMinutesStore());
  const minutesService = deps.minutesService ?? createMinutesSummaryService(appEnv);
  const liveKitService = deps.liveKitService ?? createLiveKitService(appEnv);
  const roomManager =
    deps.roomManager ?? new RoomManager({ appEnv, userStore, sessionStore });
  const emailService = deps.emailService ?? createEmailService(appEnv);

  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: appEnv.CLIENT_URL,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/health', createHealthRouter(services));
  app.use(
    '/api/auth',
    createAuthRouter({
      appEnv,
      userStore,
      emailService,
      sessionStore,
      vivaStore,
      wordBankStore,
      warmupStore,
      minutesStore,
    }),
  );
  app.use('/api/syllabus', createSyllabusRouter(syllabusStore));
  app.use(
    '/api/rooms',
    createRoomsRouter({
      appEnv,
      roomManager,
      liveKitService,
      userStore,
      sessionStore,
      syllabusStore,
    }),
  );
  app.use(
    '/api/minutes',
    createMinutesRouter({
      appEnv,
      roomManager,
      sttService,
      minutesStore,
      minutesService,
      syllabusStore,
      redis,
    }),
  );
  app.use('/api/stt', createSttRouter({ appEnv, sttService, redis }));
  app.use('/api/scaffolder', createScaffolderRouter({ appEnv, scaffolderService, redis }));
  app.use(
    '/api/sessions',
    createSessionsRouter({ appEnv, sessionStore, feedbackService, redis }),
  );
  app.use(
    '/api/history',
    createHistoryRouter({ appEnv, sessionStore, feedbackService, vivaStore }),
  );
  app.use(
    '/api/viva',
    createVivaRouter({ appEnv, vivaStore, vivaService, redis }),
  );
  app.use(
    '/api/faculty',
    createFacultyRouter({
      appEnv,
      syllabusStore,
      sessionStore,
      vivaStore,
      cloudinaryService,
      redis,
    }),
  );
  app.use(
    '/api/word-bank',
    createWordBankRouter({ appEnv, wordBankStore, redis }),
  );
  app.use(
    '/api/warmup',
    createWarmupRouter({ appEnv, warmupStore, redis }),
  );
  app.use(
    '/api/partners',
    createPartnersRouter({ appEnv, partnerStore, userStore }),
  );

  app.use((_req: Request, res: Response<ApiError>) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'The requested API route does not exist.',
      },
    });
  });

  app.use((err: unknown, _req: Request, res: Response<ApiError>, _next: NextFunction) => {
    const message =
      appEnv.NODE_ENV === 'production'
        ? 'An unexpected server error occurred.'
        : err instanceof Error
          ? err.message
          : 'An unexpected server error occurred.';

    if (appEnv.NODE_ENV !== 'test') {
      console.error('[server-error]', err instanceof Error ? err.message : 'Unknown error');
    }

    res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message,
      },
    });
  });

  return app;
}
