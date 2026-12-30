import { Router, type Response } from 'express';
import {
  CreateReportRequestSchema,
  PrivateRoomCreateSchema,
  PrivateRoomJoinSchema,
  type ApiError,
  type LiveKitTokenResponse,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireCsrf } from '../middleware/security.js';
import type { RoomManager } from '../rooms/roomManager.js';
import type { LiveKitService } from '../services/livekit.js';
import type { SessionStore } from '../services/sessionStore.js';
import type { SyllabusStore } from '../services/syllabusStore.js';
import type { UserStore } from '../services/userStore.js';

export function createRoomsRouter(options: {
  appEnv: AppEnv;
  roomManager: RoomManager;
  liveKitService: LiveKitService;
  userStore: UserStore;
  sessionStore: SessionStore;
  syllabusStore?: SyllabusStore;
}): Router {
  const { appEnv, roomManager, liveKitService, userStore, sessionStore, syllabusStore } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);

  router.post(
    '/private',
    requireAuth,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response<{ roomId: string; joinCode: string; sessionPeerId: string } | ApiError>, next) => {
      try {
        const parsed = PrivateRoomCreateSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid private room details.',
            },
          });
          return;
        }
        if (parsed.data.scheduledSessionId) {
          if (req.auth!.role !== 'faculty' && req.auth!.role !== 'admin') {
            res.status(403).json({
              error: {
                code: 'FORBIDDEN',
                message: 'Only faculty can link a TalkRoom to a scheduled session.',
              },
            });
            return;
          }
          if (!syllabusStore) {
            res.status(400).json({
              error: {
                code: 'SCHEDULED_SESSION_INVALID',
                message: 'Scheduled session verification is unavailable.',
              },
            });
            return;
          }
          const syllabus = await syllabusStore.getSyllabus();
          const scheduled = syllabus.scheduledSessions.find(
            (s) => s.id === parsed.data.scheduledSessionId,
          );
          if (!scheduled || scheduled.subjectCode !== parsed.data.subjectCode) {
            res.status(400).json({
              error: {
                code: 'SCHEDULED_SESSION_INVALID',
                message: 'No matching faculty-scheduled TalkRoom found for that subject.',
              },
            });
            return;
          }
        }

        const created = await roomManager.createPrivateRoom({
          userId: req.auth!.userId,
          ...parsed.data,
        });
        res.status(201).json(created);
      } catch (err) {
        if (err instanceof Error && err.message === 'ADULT_CONSENT_REQUIRED') {
          res.status(403).json({
            error: {
              code: 'ADULT_CONSENT_REQUIRED',
              message: 'Live peer rooms require 18+ confirmation and audio/analytics consent.',
            },
          });
          return;
        }
        next(err);
      }
    },
  );

  router.post(
    '/private/join',
    requireAuth,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response<{ roomId: string; sessionPeerId: string } | ApiError>, next) => {
      try {
        const parsed = PrivateRoomJoinSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Enter a valid 6-character join code.',
            },
          });
          return;
        }
        const joined = await roomManager.joinPrivateRoom({
          userId: req.auth!.userId,
          ...parsed.data,
        });
        res.json(joined);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'ADULT_CONSENT_REQUIRED') {
          res.status(403).json({
            error: {
              code: 'ADULT_CONSENT_REQUIRED',
              message: 'Live peer rooms require 18+ confirmation and audio/analytics consent.',
            },
          });
          return;
        }
        if (msg === 'ROOM_NOT_FOUND') {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'No active private room matches that code.' },
          });
          return;
        }
        if (msg === 'ROOM_FULL') {
          res.status(409).json({
            error: { code: 'ROOM_FULL', message: 'That private circle already has 4 participants.' },
          });
          return;
        }
        next(err);
      }
    },
  );

  router.post(
    '/:roomId/livekit-token',
    requireAuth,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response<LiveKitTokenResponse | ApiError>, next) => {
      try {
        const roomId = String(req.params.roomId ?? '');
        const user = await userStore.findById(req.auth!.userId);
        if (!user) {
          res.status(401).json({
            error: { code: 'UNAUTHORIZED', message: 'Account not found.' },
          });
          return;
        }
        if (!(user.consents.isAdultConfirmed && user.consents.audioProcessing && user.consents.analytics)) {
          res.status(403).json({
            error: {
              code: 'ADULT_CONSENT_REQUIRED',
              message: 'Audio room tokens require 18+ confirmation and audio/analytics consent.',
            },
          });
          return;
        }

        const participant = roomManager.isUserInRoom(roomId, user.id);
        if (!participant) {
          res.status(403).json({
            error: {
              code: 'NOT_ROOM_MEMBER',
              message: 'You are not an active participant in this room.',
            },
          });
          return;
        }

        const tokenResponse = await liveKitService.createAudioToken({
          roomId,
          displayName: participant.displayName,
          sessionPeerId: participant.sessionPeerId,
        });
        res.json(tokenResponse);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/:roomId/report',
    requireAuth,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response<{ ok: true; reportId: string } | ApiError>, next) => {
      try {
        const roomId = String(req.params.roomId ?? '');
        const parsed = CreateReportRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid report submission.',
            },
          });
          return;
        }

        const participant = roomManager.isUserInRoom(roomId, req.auth!.userId);
        if (!participant) {
          res.status(403).json({
            error: {
              code: 'NOT_ROOM_MEMBER',
              message: 'You can only submit reports for rooms you participated in.',
            },
          });
          return;
        }

        const targetUserId = roomManager.resolveTargetUserId(
          roomId,
          parsed.data.targetSessionPeerId,
        );

        const report = await sessionStore.createReport({
          roomId,
          reporterUserId: req.auth!.userId,
          targetUserId,
          targetSessionPeerId: parsed.data.targetSessionPeerId,
          reason: parsed.data.reason,
          note: parsed.data.note,
        });

        res.status(201).json({ ok: true, reportId: report.reportId });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
