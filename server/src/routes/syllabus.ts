import { Router, type Response } from 'express';
import { z } from 'zod';
import {
  COURSE_CODES,
  PromptLevelSchema,
  RegulationSchema,
  SyllabusResponseSchema,
  type ApiError,
  type SyllabusResponse,
} from '@thunivu/shared';
import type { SyllabusStore } from '../services/syllabusStore.js';

const SyllabusQuerySchema = z.object({
  subject: z.enum(COURSE_CODES).optional(),
  unit: z.string().min(1).optional(),
  level: z.coerce.number().pipe(PromptLevelSchema).optional(),
  regulation: RegulationSchema.optional(),
});

export function createSyllabusRouter(syllabusStore: SyllabusStore): Router {
  const router = Router();

  router.get('/', async (req, res: Response<SyllabusResponse | ApiError>, next) => {
    try {
      const parsed = SyllabusQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid syllabus filter parameters.',
            details: parsed.error.issues,
          },
        });
        return;
      }

      const data = await syllabusStore.getSyllabus({
        subjectCode: parsed.data.subject,
        unitId: parsed.data.unit,
        level: parsed.data.level,
        regulation: parsed.data.regulation,
      });

      res.json(SyllabusResponseSchema.parse(data));
    } catch (error) {
      next(error);
    }
  });

  router.get('/scheduled', async (_req, res, next) => {
    try {
      const data = await syllabusStore.getSyllabus();
      res.json({
        sessions: data.scheduledSessions,
        demoNotice: data.demoNotice,
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
