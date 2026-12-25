import { Router, type Response } from 'express';
import {
  SEEDED_PROMPTS,
  WarmupPromptResponseSchema,
  WarmupSubmitRequestSchema,
  WarmupSubmitResponseSchema,
  type ApiError,
  type WarmupPromptResponse,
  type WarmupSubmitResponse,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createRateLimiter, requireCsrf } from '../middleware/security.js';
import { evaluateTurnRuleBased, getGlossaryTermsForSubject } from '../services/feedback.js';
import type { RedisAdapter } from '../services/redis.js';
import type { WarmupStore } from '../services/warmupStore.js';

export function createWarmupRouter(options: {
  appEnv: AppEnv;
  warmupStore: WarmupStore;
  redis?: RedisAdapter;
}): Router {
  const { appEnv, warmupStore, redis } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);
  const warmupLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: appEnv.NODE_ENV === 'test' ? 120 : 30,
    keyPrefix: 'warmup',
    redis,
  });

  router.use(requireAuth);

  router.get(
    '/today',
    async (req: AuthenticatedRequest, res: Response<WarmupPromptResponse | ApiError>, next) => {
      try {
        const subjectCode =
          typeof req.query.subject === 'string' && req.query.subject.trim()
            ? req.query.subject.trim().toUpperCase()
            : undefined;
        const swapOffset = Number.isFinite(Number(req.query.swap)) ? Number(req.query.swap) : 0;

        const pool = SEEDED_PROMPTS.filter((p) =>
          subjectCode ? p.subjectCode === subjectCode : true,
        );
        const candidates = pool.length > 0 ? pool : SEEDED_PROMPTS;
        const dayIndex = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
        const picked = candidates[Math.abs(dayIndex + swapOffset) % candidates.length]!;
        const glossaryTerms = getGlossaryTermsForSubject(picked.subjectCode).slice(0, 5);
        const stats = await warmupStore.getStats(req.auth!.userId);

        res.json(
          WarmupPromptResponseSchema.parse({
            promptId: picked.id,
            subjectCode: picked.subjectCode,
            unitId: picked.unitId,
            level: picked.level,
            promptText: picked.promptText,
            durationSeconds: 60,
            starterCues: [
              'The main idea behind this is…',
              glossaryTerms[0]
                ? `In a simple example, ${glossaryTerms[0]} helps us see…`
                : 'In a simple lab example, we notice…',
            ],
            glossaryTerms,
            recentCountThisWeek: stats.recentCountThisWeek,
            totalCompleted: stats.totalCompleted,
            demoNotice:
              warmupStore.mode === 'mock'
                ? 'Demo response: warm-up progress stored in memory.'
                : null,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/submit',
    requireCsrf,
    warmupLimit,
    async (req: AuthenticatedRequest, res: Response<WarmupSubmitResponse | ApiError>, next) => {
      try {
        const parsed = WarmupSubmitRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid warm-up submission.',
            },
          });
          return;
        }

        const glossaryTerms = getGlossaryTermsForSubject(parsed.data.subjectCode);
        const evaluation = evaluateTurnRuleBased({
          turnIndex: 0,
          roundNumber: 1,
          role: 'explainer',
          text: parsed.data.answerText,
          glossaryTerms,
        });

        const clarityScore = evaluation.clarityScore ?? 1;
        const structureScore = evaluation.structureScore ?? 1;
        const stats = await warmupStore.record({
          userId: req.auth!.userId,
          promptId: parsed.data.promptId,
          subjectCode: parsed.data.subjectCode,
          answerText: parsed.data.answerText,
          durationSeconds: parsed.data.durationSeconds,
          clarityScore,
          structureScore,
        });

        const tips =
          evaluation.suggestions.length > 0
            ? evaluation.suggestions.slice(0, 2)
            : ['Keep using short, clear sentences and add one engineering example.'];

        res.status(201).json(
          WarmupSubmitResponseSchema.parse({
            clarityScore,
            structureScore,
            glossaryTermsUsed: evaluation.glossaryTermsHit,
            tips,
            recentCountThisWeek: stats.recentCountThisWeek,
            totalCompleted: stats.totalCompleted,
            encouragement:
              'Great warm-up! One quiet minute of speaking makes live circles feel much easier.',
            demoLabel: 'Demo response',
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
