import { Router, type Response } from 'express';
import {
  ScaffoldRequestSchema,
  type ApiError,
  type ScaffoldResponse,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import { createRequireAuth } from '../middleware/auth.js';
import { createRateLimiter, requireCsrf } from '../middleware/security.js';
import type { RedisAdapter } from '../services/redis.js';
import type { ScaffolderService } from '../services/scaffolder.js';

export function createScaffolderRouter(options: {
  appEnv: AppEnv;
  scaffolderService: ScaffolderService;
  redis?: RedisAdapter;
}): Router {
  const { appEnv, scaffolderService, redis } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);
  const aiRateLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: appEnv.NODE_ENV === 'test' ? 100 : 15,
    keyPrefix: 'scaffolder',
    redis,
  });

  router.post(
    '/',
    requireAuth,
    requireCsrf,
    aiRateLimit,
    async (req, res: Response<ScaffoldResponse | ApiError>, next) => {
      try {
        const parsed = ScaffoldRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid scaffolder request.',
            },
          });
          return;
        }

        const result = await scaffolderService.generateScaffold(parsed.data);
        res.json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
