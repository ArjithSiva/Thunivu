import { Router, type Response } from 'express';
import multer from 'multer';
import {
  FacultyGroupSummaryListResponseSchema,
  MINUTES_FACULTY_MIN_PARTICIPANTS,
  MINUTES_MAX_CHUNK_BYTES,
  MINUTES_MAX_CHUNK_DURATION_SECONDS,
  MINUTES_RETENTION_DAYS,
  MinutesListResponseSchema,
  MinutesSummaryPublicSchema,
  type ApiError,
  type FacultyGroupSummaryListResponse,
  type MinutesListResponse,
  type MinutesSummaryPublic,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import {
  createRequireAuth,
  requireFaculty,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { createRateLimiter, requireCsrf } from '../middleware/security.js';
import type { RoomManager } from '../rooms/roomManager.js';
import type { MinutesSummaryService } from '../services/minutes.js';
import type { MinutesStore } from '../services/minutesStore.js';
import type { RedisAdapter } from '../services/redis.js';
import { isAllowedAudioMime, type SttService } from '../services/stt.js';
import type { SyllabusStore } from '../services/syllabusStore.js';

const minutesChunkUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MINUTES_MAX_CHUNK_BYTES,
    files: 1,
  },
});

export function createMinutesRouter(options: {
  appEnv: AppEnv;
  roomManager: RoomManager;
  sttService: SttService;
  minutesStore: MinutesStore;
  minutesService: MinutesSummaryService;
  syllabusStore: SyllabusStore;
  redis?: RedisAdapter;
}): Router {
  const {
    appEnv,
    roomManager,
    sttService,
    minutesStore,
    minutesService,
    syllabusStore,
    redis,
  } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);

  const chunkLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: appEnv.NODE_ENV === 'test' ? 120 : 30,
    keyPrefix: 'minutes-chunk',
    redis,
  });

  const apiLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: appEnv.NODE_ENV === 'test' ? 120 : 30,
    keyPrefix: 'minutes-api',
    redis,
  });

  // POST /api/minutes/rooms/:roomId/chunk
  // Strictly ephemeral: multer.memoryStorage(), double-checks unanimous consent BEFORE and AFTER Whisper.
  router.post(
    '/rooms/:roomId/chunk',
    requireAuth,
    requireCsrf,
    chunkLimit,
    (req, res, next) => {
      minutesChunkUpload.single('audio')(req, res, (err: unknown) => {
        if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: {
              code: 'CHUNK_TOO_LARGE',
              message: `Audio chunk exceeds the ${Math.round(MINUTES_MAX_CHUNK_BYTES / (1024 * 1024))} MB limit.`,
            },
          } satisfies ApiError);
          return;
        }
        if (err) {
          res.status(400).json({
            error: { code: 'INVALID_UPLOAD', message: 'Could not read audio upload.' },
          } satisfies ApiError);
          return;
        }
        next();
      });
    },
    async (req: AuthenticatedRequest, res: Response, next) => {
      const roomId = String(req.params.roomId ?? '');
      const userId = req.auth!.userId;
      const file = req.file;

      try {
        if (!file) {
          res.status(400).json({
            error: { code: 'AUDIO_MISSING', message: 'Upload an audio chunk under field "audio".' },
          });
          return;
        }
        if (!isAllowedAudioMime(file.mimetype)) {
          res.status(400).json({
            error: {
              code: 'UNSUPPORTED_AUDIO_TYPE',
              message: 'Unsupported audio format. Use webm, ogg, wav, mp4, or mpeg.',
            },
          });
          return;
        }

        const rawDuration = Number(req.body?.durationSeconds ?? 15);
        const durationSeconds = Number.isFinite(rawDuration)
          ? Math.max(1, Math.min(MINUTES_MAX_CHUNK_DURATION_SECONDS, Math.round(rawDuration)))
          : 15;

        // Check #1: verify unanimous consent & caps BEFORE calling Groq Whisper.
        const preCheck = roomManager.canAcceptMinutesChunk(roomId, userId);
        if (!preCheck.ok) {
          const status =
            preCheck.code === 'FORBIDDEN'
              ? 403
              : preCheck.code === 'ROOM_NOT_FOUND'
                ? 404
                : 409;
          res.status(status).json({ error: { code: preCheck.code, message: preCheck.message } });
          return;
        }

        const member = roomManager.isUserInRoom(roomId, userId);
        if (!member) {
          res.status(403).json({
            error: { code: 'FORBIDDEN', message: 'Not a participant in this room.' },
          });
          return;
        }

        // Transcribe strictly in memory (never log audio buffer or raw transcript).
        const transcribed = await sttService.transcribeMixed({
          buffer: file.buffer,
          mimeType: file.mimetype,
          originalName: file.originalname || 'minutes-chunk.webm',
        });

        // Check #2: re-verify unanimous consent IMMEDIATELY AFTER Whisper returns.
        // If someone clicked Stop or paused mid-flight, discard transcribed text and return 409.
        const recorded = roomManager.recordMinutesChunk(roomId, {
          chunkId: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          speakerPeerId: member.sessionPeerId,
          text: transcribed.text,
          reliability: transcribed.reliability,
          reliabilityNote: transcribed.reliabilityNote,
          durationSeconds,
          createdAt: Date.now(),
        });

        if (!recorded.ok) {
          res.status(409).json({
            error: {
              code: recorded.code,
              message: recorded.message,
            },
          });
          return;
        }

        res.status(201).json({
          accepted: true,
          chunkCount: recorded.chunkCount,
          reliability: transcribed.reliability,
          reliabilityNote: transcribed.reliabilityNote,
          discardedHallucinationSegments: transcribed.discardedHallucinationSegments,
          audioDiscarded: true,
          demoLabel: transcribed.demoLabel,
        });
      } catch (error) {
        next(error);
      } finally {
        // Explicit RAM hygiene: drop audio buffer reference immediately.
        if (file) {
          file.buffer = Buffer.alloc(0);
        }
      }
    },
  );

  // POST /api/minutes/rooms/:roomId/finalize
  // Idempotent finalize: creates independent per-user copies strictly for consenting participants.
  router.post(
    '/rooms/:roomId/finalize',
    requireAuth,
    requireCsrf,
    apiLimit,
    async (req: AuthenticatedRequest, res: Response, next) => {
      const roomId = String(req.params.roomId ?? '');
      const userId = req.auth!.userId;

      if (!roomManager.isUserInRoom(roomId, userId)) {
        // Allow owner to fetch an already-created summary after room cleanup.
        const existing = await minutesStore.getSummaryBySessionForUser(roomId, userId);
        if (existing) {
          res.json({ summary: existing, alreadyFinalized: true });
          return;
        }
        // Check eligibility for a participant who consented earlier and left early.
        if (roomManager.hasMinutesConsentHistory(roomId, userId)) {
          const room = roomManager.getRoomById(roomId);
          if (room && room.status !== 'ended') {
            res.status(202).json({
              status: 'room_still_active',
              message: 'Your summary will appear in History once the circle finishes.',
            });
            return;
          }
          // Room has ended/emptied — fall through to allow idempotent finalize.
        } else {
          res.status(403).json({
            error: { code: 'FORBIDDEN', message: 'You are not a participant in this room.' },
          });
          return;
        }
      }

      const claim = roomManager.claimMinutesFinalize(roomId);
      if (!claim.claimed) {
        if (claim.reason === 'already_finalized') {
          const existing = await minutesStore.getSummaryBySessionForUser(roomId, userId);
          res.json({ summary: existing, alreadyFinalized: true });
          return;
        }
        if (claim.reason === 'in_progress') {
          res.status(202).json({ status: 'finalizing', message: 'Summary is being prepared.' });
          return;
        }
        res.status(409).json({
          error: {
            code: 'NO_MINUTES_DATA',
            message: 'No consented audio chunks are available to summarize for this circle.',
          },
        });
        return;
      }

      try {
        const generated = await minutesService.summarizeCircle({
          subjectCode: claim.subjectCode,
          topic: claim.topic,
          chunks: claim.chunks,
        });

        let callerSummary: MinutesSummaryPublic | null = null;
        // ownerUserId derived strictly from server room consent state — never request body.
        for (const ownerUserId of claim.consentedUserIds) {
          const created = await minutesStore.createSummaryForUser({
            sessionId: roomId,
            ownerUserId,
            subjectCode: claim.subjectCode,
            unitId: claim.unitId,
            topic: claim.topic,
            scheduledSessionId: claim.scheduledSessionId,
            topicsDiscussed: generated.topicsDiscussed,
            usefulPhrases: generated.usefulPhrases,
            newWords: generated.newWords,
            nextPracticeStep: generated.nextPracticeStep,
            transcriptReliability: generated.transcriptReliability,
            reliabilityNote: generated.reliabilityNote,
            isPartial: generated.isPartial,
            chunkCount: claim.chunks.length,
            mode: generated.mode,
            demoLabel: generated.demoLabel,
          });
          if (ownerUserId === userId) {
            callerSummary = created;
          }
        }

        // Faculty group summary ONLY for validated faculty-scheduled TalkRooms meeting the anonymity floor.
        let facultySummaryCreated = false;
        if (
          claim.scheduledSessionId &&
          claim.consentedUserIds.length >= MINUTES_FACULTY_MIN_PARTICIPANTS
        ) {
          const syllabus = await syllabusStore.getSyllabus();
          const scheduled = syllabus.scheduledSessions.find(
            (s) => s.id === claim.scheduledSessionId && s.subjectCode === claim.subjectCode,
          );
          if (scheduled) {
            const facultyContent = minutesService.summarizeForFaculty({
              subjectCode: claim.subjectCode,
              topic: claim.topic,
              summary: generated,
              participantCount: claim.consentedUserIds.length,
            });
            await minutesStore.saveFacultyGroupSummary({
              sessionId: roomId,
              scheduledSessionId: scheduled.id,
              subjectCode: claim.subjectCode,
              unitId: claim.unitId,
              topic: claim.topic,
              participantCount: claim.consentedUserIds.length,
              ...facultyContent,
            });
            facultySummaryCreated = true;
          }
        }

        roomManager.completeMinutesFinalize(roomId);
        res.status(201).json({
          summary: callerSummary,
          alreadyFinalized: false,
          facultySummaryCreated,
        });
      } catch (error) {
        roomManager.releaseMinutesFinalizeOnError(roomId);
        next(error);
      }
    },
  );

  // GET /api/minutes — list authenticated user's own non-expired summaries
  router.get(
    '/',
    requireAuth,
    apiLimit,
    async (req: AuthenticatedRequest, res: Response<MinutesListResponse>, next) => {
      try {
        const items = await minutesStore.listSummariesForUser(req.auth!.userId);
        res.json(
          MinutesListResponseSchema.parse({
            items,
            retentionDays: MINUTES_RETENTION_DAYS,
            demoNotice:
              minutesStore.mode === 'mock'
                ? 'Demo response: summaries stored in memory because MONGODB_URI is not configured.'
                : null,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  // GET /api/minutes/faculty-group — strictly anonymized aggregate summaries for faculty
  router.get(
    '/faculty-group',
    requireAuth,
    requireFaculty,
    apiLimit,
    async (
      req: AuthenticatedRequest,
      res: Response<FacultyGroupSummaryListResponse>,
      next,
    ) => {
      try {
        const subjectFilter =
          typeof req.query.subject === 'string' && req.query.subject.trim()
            ? req.query.subject.trim().toUpperCase()
            : undefined;
        const items = await minutesStore.listFacultyGroupSummaries(subjectFilter);
        res.json(
          FacultyGroupSummaryListResponseSchema.parse({
            items,
            retentionDays: MINUTES_RETENTION_DAYS,
            demoNotice:
              minutesStore.mode === 'mock'
                ? 'Demo response: aggregate TalkRoom summaries stored in memory.'
                : null,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  // GET /api/minutes/:id — strict owner-only read
  router.get(
    '/:id',
    requireAuth,
    apiLimit,
    async (req: AuthenticatedRequest, res: Response<MinutesSummaryPublic | ApiError>, next) => {
      try {
        const item = await minutesStore.getSummaryForUser(
          String(req.params.id ?? ''),
          req.auth!.userId,
        );
        if (!item) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Minutes Box summary not found.' },
          });
          return;
        }
        res.json(MinutesSummaryPublicSchema.parse(item));
      } catch (error) {
        next(error);
      }
    },
  );

  // DELETE /api/minutes/:id — strict owner-only delete (never affects peer copies)
  router.delete(
    '/:id',
    requireAuth,
    requireCsrf,
    apiLimit,
    async (req: AuthenticatedRequest, res: Response<{ deleted: true } | ApiError>, next) => {
      try {
        const deleted = await minutesStore.deleteSummaryForUser(
          String(req.params.id ?? ''),
          req.auth!.userId,
        );
        if (!deleted) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Minutes Box summary not found.' },
          });
          return;
        }
        res.json({ deleted: true });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
