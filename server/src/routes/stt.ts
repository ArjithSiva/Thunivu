import { Router, type Response } from 'express';
import multer from 'multer';
import type { ApiError, SttResponse } from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import { createRequireAuth } from '../middleware/auth.js';
import { createRateLimiter, requireCsrf } from '../middleware/security.js';
import type { RedisAdapter } from '../services/redis.js';
import {
  isAllowedAudioMime,
  MAX_ENGLISH_AUDIO_BYTES,
  MAX_TAMIL_AUDIO_BYTES,
  type SttService,
} from '../services/stt.js';

function createMemoryUpload(maxBytes: number) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1 },
  });
}

export function createSttRouter(options: {
  appEnv: AppEnv;
  sttService: SttService;
  redis?: RedisAdapter;
}): Router {
  const { appEnv, sttService, redis } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);
  const sttLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: appEnv.NODE_ENV === 'test' ? 100 : 20,
    keyPrefix: 'stt',
    redis,
  });

  const englishUpload = createMemoryUpload(MAX_ENGLISH_AUDIO_BYTES);
  const tamilUpload = createMemoryUpload(MAX_TAMIL_AUDIO_BYTES);

  router.post(
    '/english',
    requireAuth,
    requireCsrf,
    sttLimit,
    englishUpload.single('audio'),
    async (req, res: Response<SttResponse | ApiError>, next) => {
      try {
        const file = req.file;
        if (!file) {
          res.status(400).json({
            error: { code: 'AUDIO_MISSING', message: 'Upload an audio clip under field "audio".' },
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

        const result = await sttService.transcribeEnglish({
          buffer: file.buffer,
          mimeType: file.mimetype,
          originalName: file.originalname,
        });
        res.json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/tamil',
    requireAuth,
    requireCsrf,
    sttLimit,
    tamilUpload.single('audio'),
    async (req, res: Response<SttResponse | ApiError>, next) => {
      try {
        const file = req.file;
        if (!file) {
          res.status(400).json({
            error: { code: 'AUDIO_MISSING', message: 'Upload a short Tamil audio clip.' },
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

        const result = await sttService.transcribeTamil({
          buffer: file.buffer,
          mimeType: file.mimetype,
          originalName: file.originalname,
        });
        res.json(result);
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
