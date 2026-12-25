import crypto from 'node:crypto';
import { Router, type Response } from 'express';
import {
  VivaAnswerRequestSchema,
  VivaAnswerResponseSchema,
  VivaCompleteRequestSchema,
  VivaHintResponseSchema,
  VivaRetryResponseSchema,
  VivaSessionSchema,
  VivaStartRequestSchema,
  type ApiError,
  type VivaAnswerResponse,
  type VivaHintResponse,
  type VivaRetryResponse,
  type VivaSession,
  type VivaTurn,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import { createRequireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createRateLimiter, requireCsrf } from '../middleware/security.js';
import type { RedisAdapter } from '../services/redis.js';
import { resolveTopicMeta, type VivaService } from '../services/viva.js';
import type { StoredVivaSession, VivaStore } from '../services/vivaStore.js';

function toPublicVivaSession(session: StoredVivaSession): VivaSession {
  // Never leak internal `userId` or `askedQuestionIds` unnecessarily.
  return VivaSessionSchema.parse({
    id: session.id,
    subjectCode: session.subjectCode,
    unitId: session.unitId,
    topicId: session.topicId,
    topicTitle: session.topicTitle,
    difficulty: session.difficulty,
    mode: session.mode,
    questionCount: session.questionCount,
    status: session.status,
    confidencePre: session.confidencePre,
    confidencePost: session.confidencePost,
    startedAt: session.startedAt,
    endedAt: session.endedAt,
    introMessage: session.introMessage,
    customAbstract: session.customAbstract ?? null,
    currentQuestion: session.currentQuestion,
    turns: session.turns,
    summary: session.summary,
  });
}

export function createVivaRouter(options: {
  appEnv: AppEnv;
  vivaStore: VivaStore;
  vivaService: VivaService;
  redis?: RedisAdapter;
}): Router {
  const { appEnv, vivaStore, vivaService, redis } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);
  const vivaLimit = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: appEnv.NODE_ENV === 'test' ? 150 : 30,
    keyPrefix: 'viva',
    redis,
  });

  async function requireOwnedSession(
    req: AuthenticatedRequest,
    res: Response<ApiError>,
  ): Promise<StoredVivaSession | null> {
    const id = String(req.params.id ?? '');
    const session = await vivaStore.getSession(id);
    if (!session) {
      res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Viva session not found.' },
      });
      return null;
    }
    if (session.userId !== req.auth!.userId) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'This viva session is private to its owner.',
        },
      });
      return null;
    }
    return session;
  }

  // POST /api/viva/sessions — start a private Dr. Arivu session
  router.post(
    '/sessions',
    requireAuth,
    requireCsrf,
    vivaLimit,
    async (req: AuthenticatedRequest, res: Response<VivaSession | ApiError>, next) => {
      try {
        const parsed = VivaStartRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid viva setup.',
            },
          });
          return;
        }

        const { subject, unit, topic } = resolveTopicMeta(
          parsed.data.subjectCode,
          parsed.data.unitId,
          parsed.data.topicId,
        );

        const customAbstract = parsed.data.customAbstract?.trim() || null;
        const effectiveTopicTitle = customAbstract ? 'Lab / project abstract viva' : topic.title;

        const firstQuestion = await vivaService.getNextQuestion({
          subjectCode: subject.code,
          unitId: unit.id,
          topicId: topic.id,
          topicTitle: effectiveTopicTitle,
          customAbstract,
          difficulty: parsed.data.difficulty,
          mode: parsed.data.mode,
          questionNumber: 1,
          askedQuestionIds: [],
        });

        const introMessage = vivaService.buildIntroMessage(
          parsed.data.mode,
          effectiveTopicTitle,
          firstQuestion.durationSeconds,
        );

        const session = await vivaStore.createSession({
          id: `viva_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`,
          userId: req.auth!.userId,
          subjectCode: subject.code,
          unitId: unit.id,
          topicId: topic.id,
          topicTitle: effectiveTopicTitle,
          difficulty: parsed.data.difficulty,
          mode: parsed.data.mode,
          questionCount: parsed.data.questionCount,
          confidencePre: parsed.data.confidencePre,
          introMessage,
          customAbstract,
          currentQuestion: firstQuestion,
        });

        res.status(201).json(toPublicVivaSession(session));
      } catch (error) {
        next(error);
      }
    },
  );

  // GET /api/viva/sessions/:id — owner-only detail
  router.get(
    '/sessions/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response<VivaSession | ApiError>, next) => {
      try {
        const session = await requireOwnedSession(req, res as Response<ApiError>);
        if (!session) return;
        res.json(toPublicVivaSession(session));
      } catch (error) {
        next(error);
      }
    },
  );

  // POST /api/viva/sessions/:id/answer — evaluate answer & return follow-up or next question
  router.post(
    '/sessions/:id/answer',
    requireAuth,
    requireCsrf,
    vivaLimit,
    async (req: AuthenticatedRequest, res: Response<VivaAnswerResponse | ApiError>, next) => {
      try {
        const session = await requireOwnedSession(req, res as Response<ApiError>);
        if (!session) return;

        if (session.status === 'completed' || !session.currentQuestion) {
          res.status(400).json({
            error: {
              code: 'SESSION_COMPLETE',
              message: 'This viva session has already finished its questions.',
            },
          });
          return;
        }

        const parsed = VivaAnswerRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid answer payload.',
            },
          });
          return;
        }

        const question = session.currentQuestion;
        const feedback = await vivaService.evaluateAnswer({
          subjectCode: session.subjectCode,
          question,
          answerTranscript: parsed.data.answerTranscript,
          timedOut: parsed.data.timedOut,
        });

        const turn: VivaTurn = {
          seq: session.turns.length,
          questionNumber: question.questionNumber,
          questionId: question.questionId,
          questionText: question.questionText,
          isFollowup: question.isFollowup,
          followupNumber: question.followupNumber,
          isAiGenerated: question.isAiGenerated,
          sourceLabel: question.sourceLabel,
          referenceKeyPoints: question.referenceKeyPoints,
          answerTranscript: parsed.data.answerTranscript,
          durationSeconds: parsed.data.durationSeconds,
          retriesCount: 0,
          feedback,
          createdAt: new Date().toISOString(),
        };

        await vivaStore.appendTurn(session.id, turn);

        // Adaptive follow-up check (max 2 at Level 2–3, 0 at Level 1)
        const followupQuestion = await vivaService.maybeGenerateFollowup({
          subjectCode: session.subjectCode,
          topicTitle: session.topicTitle,
          difficulty: session.difficulty,
          currentQuestion: question,
          answerTranscript: parsed.data.answerTranscript,
          timedOut: parsed.data.timedOut,
        });

        let nextQuestion = null;
        let isSessionQuestionsComplete = false;

        if (followupQuestion) {
          await vivaStore.updateCurrentQuestion(
            session.id,
            followupQuestion,
            followupQuestion.questionId,
          );
        } else if (question.questionNumber < session.questionCount) {
          nextQuestion = await vivaService.getNextQuestion({
            subjectCode: session.subjectCode,
            unitId: session.unitId,
            topicId: session.topicId,
            topicTitle: session.topicTitle,
            customAbstract: session.customAbstract ?? null,
            difficulty: session.difficulty,
            mode: session.mode,
            questionNumber: question.questionNumber + 1,
            askedQuestionIds: session.askedQuestionIds,
          });
          await vivaStore.updateCurrentQuestion(
            session.id,
            nextQuestion,
            nextQuestion.questionId,
          );
        } else {
          isSessionQuestionsComplete = true;
          await vivaStore.updateCurrentQuestion(session.id, null);
        }

        const timedOutMoveOnMessage =
          parsed.data.timedOut && session.mode === 'exam'
            ? "Time is up for this question — no worries, let's politely move forward."
            : null;

        res.json(
          VivaAnswerResponseSchema.parse({
            turn,
            feedback,
            followupQuestion,
            nextQuestion,
            isSessionQuestionsComplete,
            timedOutMoveOnMessage,
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  // POST /api/viva/sessions/:id/retry — privately retry current/last question with zero shame
  router.post(
    '/sessions/:id/retry',
    requireAuth,
    requireCsrf,
    vivaLimit,
    async (req: AuthenticatedRequest, res: Response<VivaRetryResponse | ApiError>, next) => {
      try {
        const session = await requireOwnedSession(req, res as Response<ApiError>);
        if (!session) return;

        if (session.status === 'completed') {
          res.status(400).json({
            error: {
              code: 'SESSION_COMPLETE',
              message: 'Cannot retry questions on a completed session.',
            },
          });
          return;
        }

        const lastTurn = session.turns[session.turns.length - 1];
        if (!lastTurn) {
          if (!session.currentQuestion) {
            res.status(400).json({
              error: { code: 'NO_QUESTION', message: 'No active question to retry.' },
            });
            return;
          }
          res.json(
            VivaRetryResponseSchema.parse({
              sessionId: session.id,
              question: session.currentQuestion,
              message: 'Take your time and try answering whenever you are ready.',
            }),
          );
          return;
        }

        const retryQuestion = {
          questionId: lastTurn.questionId,
          questionText: lastTurn.questionText,
          isFollowup: lastTurn.isFollowup,
          followupNumber: lastTurn.followupNumber,
          questionNumber: lastTurn.questionNumber,
          durationSeconds: vivaService.getDurationForDifficulty(session.difficulty, session.mode),
          isAiGenerated: lastTurn.isAiGenerated,
          sourceLabel: lastTurn.sourceLabel,
          referenceKeyPoints: lastTurn.referenceKeyPoints,
        };

        await vivaStore.incrementLastTurnRetry(session.id, lastTurn.questionId);
        await vivaStore.updateCurrentQuestion(session.id, retryQuestion);

        res.json(
          VivaRetryResponseSchema.parse({
            sessionId: session.id,
            question: retryQuestion,
            message: 'Good habit — practicing a question again privately helps build fluency.',
          }),
        );
      } catch (error) {
        next(error);
      }
    },
  );

  // POST /api/viva/sessions/:id/hint — Gentle mode ONLY (400 in Exam mode)
  router.post(
    '/sessions/:id/hint',
    requireAuth,
    requireCsrf,
    vivaLimit,
    async (req: AuthenticatedRequest, res: Response<VivaHintResponse | ApiError>, next) => {
      try {
        const session = await requireOwnedSession(req, res as Response<ApiError>);
        if (!session) return;

        if (session.mode === 'exam') {
          res.status(400).json({
            error: {
              code: 'EXAM_MODE_NO_HINTS',
              message: 'Hints and the Tamil Scaffolder are disabled in Exam mode.',
            },
          });
          return;
        }

        if (!session.currentQuestion) {
          res.status(400).json({
            error: { code: 'NO_QUESTION', message: 'No active question for a hint.' },
          });
          return;
        }

        const hint = await vivaService.generateHint({
          subjectCode: session.subjectCode,
          question: session.currentQuestion,
        });
        res.json(VivaHintResponseSchema.parse(hint));
      } catch (error) {
        next(error);
      }
    },
  );

  // POST /api/viva/sessions/:id/complete — save confidencePost & return Viva Readiness Summary
  router.post(
    '/sessions/:id/complete',
    requireAuth,
    requireCsrf,
    vivaLimit,
    async (req: AuthenticatedRequest, res: Response<VivaSession | ApiError>, next) => {
      try {
        const session = await requireOwnedSession(req, res as Response<ApiError>);
        if (!session) return;

        const parsed = VivaCompleteRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid confidence rating.',
            },
          });
          return;
        }

        const summary = vivaService.buildReadinessSummary({
          topicTitle: session.topicTitle,
          turns: session.turns,
          confidencePre: session.confidencePre,
          confidencePost: parsed.data.confidencePost,
        });

        const completed = await vivaStore.completeSession(
          session.id,
          parsed.data.confidencePost,
          summary,
        );
        if (!completed) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Viva session not found.' },
          });
          return;
        }

        res.json(toPublicVivaSession(completed));
      } catch (error) {
        next(error);
      }
    },
  );

  // DELETE /api/viva/sessions/:id — permanently delete own viva session & turns
  router.delete(
    '/sessions/:id',
    requireAuth,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response<{ deleted: true } | ApiError>, next) => {
      try {
        const session = await requireOwnedSession(req, res as Response<ApiError>);
        if (!session) return;

        await vivaStore.deleteSession(session.id, req.auth!.userId);
        res.json({ deleted: true });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
