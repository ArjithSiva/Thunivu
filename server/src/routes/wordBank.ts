import { Router, type Response } from 'express';
import {
  WordBankCreateRequestSchema,
  WordBankItemSchema,
  WordBankListResponseSchema,
  WordBankUpdateRequestSchema,
  type ApiError,
  type WordBankItem,
  type WordBankListResponse,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createRateLimiter, requireCsrf } from '../middleware/security.js';
import type { RedisAdapter } from '../services/redis.js';
import type { WordBankStore } from '../services/wordBankStore.js';

export function createWordBankRouter(options: {
  appEnv: AppEnv;
  wordBankStore: WordBankStore;
  redis?: RedisAdapter;
}): Router {
  const { appEnv, wordBankStore, redis } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);
  const wbLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: appEnv.NODE_ENV === 'test' ? 120 : 40,
    keyPrefix: 'wordbank',
    redis,
  });

  router.use(requireAuth);

  router.get(
    '/',
    async (req: AuthenticatedRequest, res: Response<WordBankListResponse | ApiError>, next) => {
      try {
        const subjectCode =
          typeof req.query.subject === 'string' && req.query.subject.trim()
            ? req.query.subject.trim().toUpperCase()
            : undefined;
        const search =
          typeof req.query.q === 'string' && req.query.q.trim()
            ? req.query.q.trim()
            : undefined;

        const items = await wordBankStore.list(req.auth!.userId, { subjectCode, search });
        res.json(
          WordBankListResponseSchema.parse({
            items,
            total: items.length,
            demoNotice:
              wordBankStore.mode === 'mock'
                ? 'Demo response: word bank stored in memory for this session.'
                : null,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/',
    requireCsrf,
    wbLimit,
    async (req: AuthenticatedRequest, res: Response<WordBankItem | ApiError>, next) => {
      try {
        const parsed = WordBankCreateRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid word bank entry.',
            },
          });
          return;
        }
        const item = await wordBankStore.upsert(req.auth!.userId, parsed.data);
        res.status(201).json(WordBankItemSchema.parse(item));
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/:id',
    requireCsrf,
    wbLimit,
    async (req: AuthenticatedRequest, res: Response<WordBankItem | ApiError>, next) => {
      try {
        const id = String(req.params.id ?? '');
        const existing = await wordBankStore.getById(id);
        if (!existing) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Word bank item not found.' },
          });
          return;
        }
        if (existing.userId !== req.auth!.userId) {
          res.status(403).json({
            error: { code: 'FORBIDDEN', message: 'You can only edit your own word bank.' },
          });
          return;
        }

        const parsed = WordBankUpdateRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid update payload.',
            },
          });
          return;
        }

        const updated = await wordBankStore.update(id, req.auth!.userId, parsed.data);
        if (!updated) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Word bank item not found.' },
          });
          return;
        }
        res.json(WordBankItemSchema.parse(updated));
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    '/:id',
    requireCsrf,
    wbLimit,
    async (req: AuthenticatedRequest, res: Response<{ deleted: true } | ApiError>, next) => {
      try {
        const id = String(req.params.id ?? '');
        const existing = await wordBankStore.getById(id);
        if (!existing) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Word bank item not found.' },
          });
          return;
        }
        if (existing.userId !== req.auth!.userId) {
          res.status(403).json({
            error: { code: 'FORBIDDEN', message: 'You can only delete your own word bank items.' },
          });
          return;
        }
        await wordBankStore.remove(id, req.auth!.userId);
        res.json({ deleted: true });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
