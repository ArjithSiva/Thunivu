import { Router, type Response } from 'express';
import {
  PartnerRequestBodySchema,
  PartnerRequestResponseSchema,
  PartnersListResponseSchema,
  PracticePartnerPublicSchema,
  type ApiError,
  type PartnerRequestResponse,
  type PartnersListResponse,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/security.js';
import type { PartnerStore } from '../services/partnerStore.js';
import type { UserStore } from '../services/userStore.js';

export function createPartnersRouter(options: {
  appEnv: AppEnv;
  partnerStore: PartnerStore;
  userStore: UserStore;
}): Router {
  const { appEnv, partnerStore, userStore } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);

  // POST /api/partners/request — one-sided requests stay hidden until mutual
  router.post(
    '/request',
    requireAuth,
    requireCsrf,
    async (
      req: AuthenticatedRequest,
      res: Response<PartnerRequestResponse | ApiError>,
      next,
    ) => {
      try {
        const parsed = PartnerRequestBodySchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Enter a valid peer pseudonym.',
            },
          });
          return;
        }

        const target = await userStore.findByPseudonym?.(parsed.data.targetPseudonym);
        if (target && target.id !== req.auth!.userId) {
          await partnerStore.upsertRequest(
            req.auth!.userId,
            target.id,
            parsed.data.sharedSubject,
          );
        }

        // Always return the same generic response so one-sided requests & unknown pseudonyms never leak.
        res.status(201).json(
          PartnerRequestResponseSchema.parse({
            ok: true,
            status: 'recorded',
            message:
              'Request saved privately. You will only see each other if both of you add each other.',
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  // GET /api/partners — strictly mutual partners, pseudonym + avatar + sharedSubject ONLY
  router.get(
    '/',
    requireAuth,
    async (
      req: AuthenticatedRequest,
      res: Response<PartnersListResponse | ApiError>,
      next,
    ) => {
      try {
        const mutualIds = await partnerStore.listMutualPartnerIds(req.auth!.userId);
        const partners = [];
        for (const item of mutualIds) {
          const peer = await userStore.findById(item.partnerId);
          if (!peer) continue;
          partners.push(
            PracticePartnerPublicSchema.parse({
              partnerId: peer.id,
              pseudonym: peer.pseudonym,
              avatar: peer.avatar,
              sharedSubject: item.sharedSubject,
            }),
          );
        }

        res.json(
          PartnersListResponseSchema.parse({
            partners,
            demoNotice:
              partnerStore.mode === 'mock'
                ? 'Demo response: practice partners stored in memory.'
                : null,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  // DELETE /api/partners/:partnerId — removes mutual link for both users
  router.delete(
    '/:partnerId',
    requireAuth,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response<{ ok: true } | ApiError>, next) => {
      try {
        const partnerId = String(req.params.partnerId ?? '');
        if (!partnerId) {
          res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Missing partner ID.' },
          });
          return;
        }
        await partnerStore.removeMutual(req.auth!.userId, partnerId);
        res.json({ ok: true });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
