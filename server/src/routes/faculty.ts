import multer from 'multer';
import { Router, type Response } from 'express';
import {
  BADGE_CATALOGUE,
  CsvImportResultSchema,
  FacultyAnalyticsResponseSchema,
  FacultyPromptCreateSchema,
  FacultyVivaQuestionCreateSchema,
  LogoUploadResponseSchema,
  ScheduleSessionCreateSchema,
  SyllabusCsvRowSchema,
  type ApiError,
  type CsvImportResult,
  type FacultyAnalyticsResponse,
  type LogoUploadResponse,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import {
  createRequireAuth,
  requireFaculty,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { createRateLimiter, requireCsrf } from '../middleware/security.js';
import {
  ALLOWED_LOGO_MIME_TYPES,
  MAX_LOGO_BYTES,
  type CloudinaryService,
} from '../services/cloudinary.js';
import { evaluateTurnRuleBased, getGlossaryTermsForSubject } from '../services/feedback.js';
import type { RedisAdapter } from '../services/redis.js';
import type { SessionStore } from '../services/sessionStore.js';
import type { SyllabusStore } from '../services/syllabusStore.js';
import type { VivaStore } from '../services/vivaStore.js';

const csvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1 * 1024 * 1024 }, // 1 MB CSV cap
});

const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_LOGO_BYTES },
});

/** Strip leading spreadsheet formula prefixes (=, +, -, @) to neutralize CSV injection. */
export function sanitizeCsvCell(raw: string): string {
  const trimmed = raw.trim();
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    return trimmed.replace(/^[=+\-@\t\r]+/, '').trim();
  }
  return trimmed;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(sanitizeCsvCell(current));
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(sanitizeCsvCell(current));
  return result;
}

export function createFacultyRouter(options: {
  appEnv: AppEnv;
  syllabusStore: SyllabusStore;
  sessionStore: SessionStore;
  vivaStore: VivaStore;
  cloudinaryService: CloudinaryService;
  redis?: RedisAdapter;
}): Router {
  const { appEnv, syllabusStore, sessionStore, vivaStore, cloudinaryService, redis } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);
  const facultyLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: appEnv.NODE_ENV === 'test' ? 120 : 30,
    keyPrefix: 'faculty',
    redis,
  });

  // Guard every /api/faculty/* route with auth + faculty role
  router.use(requireAuth, requireFaculty);

  // GET /api/faculty/analytics — STRICT anonymized aggregates only
  router.get(
    '/analytics',
    async (req: AuthenticatedRequest, res: Response<FacultyAnalyticsResponse | ApiError>, next) => {
      try {
        const subjectFilter =
          typeof req.query.subject === 'string' && req.query.subject.trim()
            ? req.query.subject.trim().toUpperCase()
            : undefined;

        const sessions = await sessionStore.listAllSessionsForAggregate(subjectFilter);
        const vivaSessions = await vivaStore.listAllForAggregate(subjectFilter);
        const badgeCountsMap = await sessionStore.listAllBadgeCountsForAggregate();

        // Count unique active participants strictly as an integer — never emit IDs.
        const uniqueParticipantIds = new Set<string>();
        let totalDurationSec = 0;
        let speakingTurnsTotal = 0;
        let missingClosingCount = 0;
        let vagueWordTurnsCount = 0;
        let lowGlossaryTurnsCount = 0;
        let claritySum = 0;
        let structureSum = 0;
        let scoredTurnCount = 0;

        for (const session of sessions) {
          for (const p of session.participants) {
            uniqueParticipantIds.add(p.userId);
          }
          const glossary = getGlossaryTermsForSubject(session.subjectCode);
          for (const turn of session.turns) {
            totalDurationSec += turn.durationSeconds;
            speakingTurnsTotal += 1;
            const role =
              turn.role === 'explainer' || turn.role === 'summarizer' ? turn.role : 'explainer';
            const evalRes = evaluateTurnRuleBased({
              turnIndex: 0,
              roundNumber: turn.roundNumber,
              role,
              text: turn.text,
              glossaryTerms: glossary,
            });
            if (evalRes.clarityScore !== null && evalRes.structureScore !== null) {
              claritySum += evalRes.clarityScore;
              structureSum += evalRes.structureScore;
              scoredTurnCount += 1;
              if (!evalRes.hasClosingMarker) missingClosingCount += 1;
              if (evalRes.vagueWordsFound.length > 0) vagueWordTurnsCount += 1;
              if (evalRes.glossaryTermsHit.length === 0) lowGlossaryTurnsCount += 1;
            }
          }
        }

        const totalCirclesCompleted = sessions.filter((s) => s.endedAt !== null).length;
        const avgSessionDurationSeconds =
          sessions.length > 0 ? Math.round(totalDurationSec / sessions.length) : 0;

        const participantTotalSlots = sessions.reduce((s, x) => s + x.participants.length, 0);
        const participationRatePercent =
          participantTotalSlots > 0
            ? Math.min(100, Math.round((speakingTurnsTotal / participantTotalSlots) * 100))
            : 0;

        const pct = (count: number) =>
          scoredTurnCount > 0 ? Math.round((count / scoredTurnCount) * 100) : 0;

        const commonIssues = [
          {
            label: 'Missing closing summary marker',
            count: missingClosingCount,
            percent: pct(missingClosingCount),
          },
          {
            label: 'Low technical glossary usage',
            count: lowGlossaryTurnsCount,
            percent: pct(lowGlossaryTurnsCount),
          },
          {
            label: 'Overuse of vague words ("thing", "stuff")',
            count: vagueWordTurnsCount,
            percent: pct(vagueWordTurnsCount),
          },
        ];

        const badgeDistribution = BADGE_CATALOGUE.map((badge) => ({
          badgeTypeId: badge.id,
          label_en: badge.label_en,
          count: badgeCountsMap[badge.id] ?? 0,
        }));
        const totalBadgesAwarded = badgeDistribution.reduce((sum, b) => sum + b.count, 0);

        const gentleCount = vivaSessions.filter((v) => v.mode === 'gentle').length;
        const examCount = vivaSessions.filter((v) => v.mode === 'exam').length;
        const completedVivas = vivaSessions.filter(
          (v) => v.status === 'completed' && v.confidencePost !== null,
        );
        const avgConfidenceDelta =
          completedVivas.length > 0
            ? Math.round(
                (completedVivas.reduce(
                  (sum, v) => sum + ((v.confidencePost ?? v.confidencePre) - v.confidencePre),
                  0,
                ) /
                  completedVivas.length) *
                  100,
              ) / 100
            : null;

        const payload = FacultyAnalyticsResponseSchema.parse({
          subjectFilter: subjectFilter ?? null,
          totalActiveStudents: uniqueParticipantIds.size,
          totalCirclesCompleted,
          avgSessionDurationSeconds,
          participationRatePercent,
          avgClarity:
            scoredTurnCount > 0 ? Math.round((claritySum / scoredTurnCount) * 10) / 10 : null,
          avgStructure:
            scoredTurnCount > 0 ? Math.round((structureSum / scoredTurnCount) * 10) / 10 : null,
          commonIssues,
          badgeDistribution,
          totalBadgesAwarded,
          vivaUsage: {
            totalSessions: vivaSessions.length,
            gentleCount,
            examCount,
            avgConfidenceDelta,
          },
          generatedAt: new Date().toISOString(),
          demoNotice:
            sessionStore.mode === 'mock'
              ? 'Demo response: anonymized aggregates computed from in-memory stores.'
              : null,
        });

        res.json(payload);
      } catch (error) {
        next(error);
      }
    },
  );

  // POST /api/faculty/prompts
  router.post(
    '/prompts',
    requireCsrf,
    facultyLimit,
    async (req: AuthenticatedRequest, res: Response, next) => {
      try {
        const parsed = FacultyPromptCreateSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid speaking prompt.',
            },
          });
          return;
        }
        const prompt = await syllabusStore.addPrompt(parsed.data);
        res.status(201).json({ prompt });
      } catch (error) {
        next(error);
      }
    },
  );

  // POST /api/faculty/viva-questions
  router.post(
    '/viva-questions',
    requireCsrf,
    facultyLimit,
    async (req: AuthenticatedRequest, res: Response, next) => {
      try {
        const parsed = FacultyVivaQuestionCreateSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid viva question.',
            },
          });
          return;
        }
        const question = await syllabusStore.addVivaQuestion(parsed.data);
        res.status(201).json({ question });
      } catch (error) {
        next(error);
      }
    },
  );

  // POST /api/faculty/syllabus/import-csv
  router.post(
    '/syllabus/import-csv',
    requireCsrf,
    facultyLimit,
    csvUpload.single('file'),
    async (req: AuthenticatedRequest, res: Response<CsvImportResult | ApiError>, next) => {
      try {
        const file = req.file;
        let csvText = '';
        if (file) {
          const isCsv =
            file.mimetype === 'text/csv' ||
            file.mimetype === 'application/csv' ||
            file.mimetype === 'text/plain' ||
            file.originalname.toLowerCase().endsWith('.csv');
          if (!isCsv) {
            res.status(400).json({
              error: { code: 'INVALID_FILE', message: 'Please upload a .csv file.' },
            });
            return;
          }
          csvText = file.buffer.toString('utf8');
        } else if (typeof req.body?.csvText === 'string') {
          csvText = req.body.csvText;
        } else {
          res.status(400).json({
            error: { code: 'MISSING_FILE', message: 'Upload a CSV file or provide csvText.' },
          });
          return;
        }

        const lines = csvText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);

        if (lines.length < 2) {
          res.status(400).json({
            error: {
              code: 'EMPTY_CSV',
              message: 'CSV must include a header row and at least one topic row.',
            },
          });
          return;
        }

        const headers = parseCsvLine(lines[0]!).map((h) => h.toLowerCase());
        const idx = (name: string) => headers.indexOf(name.toLowerCase());

        const errors: CsvImportResult['errors'] = [];
        const addedTopics: CsvImportResult['addedTopics'] = [];
        let skippedCount = 0;

        for (let r = 1; r < lines.length; r += 1) {
          const cols = parseCsvLine(lines[r]!);
          const candidate = {
            subjectCode: (cols[idx('subjectcode')] ?? '').toUpperCase(),
            unitNumber: cols[idx('unitnumber')] ?? '',
            unitTitle: cols[idx('unittitle')] ?? '',
            topicTitle: cols[idx('topictitle')] ?? '',
            topicSummary: cols[idx('topicsummary')] || undefined,
            glossaryTerms: cols[idx('glossaryterms')] || undefined,
          };

          const parsedRow = SyllabusCsvRowSchema.safeParse(candidate);
          if (!parsedRow.success) {
            skippedCount += 1;
            errors.push({
              row: r + 1,
              message: parsedRow.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
            });
            continue;
          }

          const added = await syllabusStore.importCsvTopic(parsedRow.data);
          addedTopics.push(added);
        }

        res.json(
          CsvImportResultSchema.parse({
            importedCount: addedTopics.length,
            skippedCount,
            errors,
            addedTopics,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  // POST /api/faculty/scheduled
  router.post(
    '/scheduled',
    requireCsrf,
    facultyLimit,
    async (req: AuthenticatedRequest, res: Response, next) => {
      try {
        const parsed = ScheduleSessionCreateSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid scheduled session.',
            },
          });
          return;
        }
        const session = await syllabusStore.addScheduledSession(parsed.data);
        res.status(201).json({ session });
      } catch (error) {
        next(error);
      }
    },
  );

  // DELETE /api/faculty/scheduled/:id
  router.delete(
    '/scheduled/:id',
    requireCsrf,
    facultyLimit,
    async (req: AuthenticatedRequest, res: Response, next) => {
      try {
        const ok = await syllabusStore.deleteScheduledSession(String(req.params.id ?? ''));
        if (!ok) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Scheduled session not found.' },
          });
          return;
        }
        res.json({ deleted: true });
      } catch (error) {
        next(error);
      }
    },
  );

  // POST /api/faculty/logo — Cloudinary adapter (faculty college logos only)
  router.post(
    '/logo',
    requireCsrf,
    facultyLimit,
    logoUpload.single('logo'),
    async (req: AuthenticatedRequest, res: Response<LogoUploadResponse | ApiError>, next) => {
      try {
        const file = req.file;
        if (!file) {
          res.status(400).json({
            error: { code: 'MISSING_FILE', message: 'Please attach an image file.' },
          });
          return;
        }
        if (!ALLOWED_LOGO_MIME_TYPES.has(file.mimetype)) {
          res.status(400).json({
            error: {
              code: 'INVALID_MIME',
              message: 'Only PNG, JPEG, WebP, or SVG logo images are allowed.',
            },
          });
          return;
        }

        const uploaded = await cloudinaryService.uploadFacultyLogo({
          buffer: file.buffer,
          mimeType: file.mimetype,
          originalName: file.originalname || 'college-logo.png',
        });

        res.status(201).json(LogoUploadResponseSchema.parse(uploaded));
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
