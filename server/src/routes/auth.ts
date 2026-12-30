import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router, type Response } from 'express';
import { z } from 'zod';
import {
  BADGE_CATALOGUE,
  generatePseudonym,
  LoginRequestSchema,
  PasswordResetConfirmSchema,
  PasswordResetRequestSchema,
  RegisterRequestSchema,
  UpdateProfileRequestSchema,
  VerifyEmailRequestSchema,
  type ApiError,
  type AuthResponse,
  type CsrfTokenResponse,
  type SocketTokenResponse,
} from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import {
  clearAuthCookie,
  createRequireAuth,
  issueAuthCookie,
  signSocketToken,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { createRateLimiter, issueCsrfCookie, requireCsrf } from '../middleware/security.js';
import type { EmailService } from '../services/email.js';
import type { MinutesStore } from '../services/minutesStore.js';
import type { SessionStore } from '../services/sessionStore.js';
import { toPublicUser, type UserStore } from '../services/userStore.js';
import type { VivaStore } from '../services/vivaStore.js';
import type { WarmupStore } from '../services/warmupStore.js';
import type { WordBankStore } from '../services/wordBankStore.js';

const DeleteAccountSchema = z.object({
  password: z.string().min(1, 'Confirm your password to delete your account.'),
});

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function generateUniquePseudonym(userStore: UserStore): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = generatePseudonym();
    if (!(await userStore.isPseudonymTaken(candidate))) {
      return candidate;
    }
  }
  return `Circle${crypto.randomInt(1000, 9999)}`;
}

export function createAuthRouter(options: {
  appEnv: AppEnv;
  userStore: UserStore;
  emailService: EmailService;
  sessionStore?: SessionStore;
  vivaStore?: VivaStore;
  wordBankStore?: WordBankStore;
  warmupStore?: WarmupStore;
  minutesStore?: MinutesStore;
}): Router {
  const {
    appEnv,
    userStore,
    emailService,
    sessionStore,
    vivaStore,
    wordBankStore,
    warmupStore,
    minutesStore,
  } = options;
  const router = Router();
  const requireAuth = createRequireAuth(appEnv);
  const authRateLimit = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: appEnv.NODE_ENV === 'test' ? 100 : 30,
    keyPrefix: 'auth',
  });

  const demoNotice =
    userStore.mode === 'mock'
      ? 'Demo response: account stored in memory because MONGODB_URI is not configured.'
      : null;

  router.get('/csrf', (_req, res: Response<CsrfTokenResponse>) => {
    const csrfToken = issueCsrfCookie(res, appEnv);
    res.json({ csrfToken });
  });

  router.post(
    '/register',
    authRateLimit,
    requireCsrf,
    async (req, res: Response<AuthResponse | ApiError>, next) => {
      try {
        const parsed = RegisterRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid registration details.',
              details: parsed.error.issues,
            },
          });
          return;
        }

        const data = parsed.data;

        if (data.role === 'faculty') {
          if (!appEnv.FACULTY_INVITE_CODE) {
            res.status(403).json({
              error: {
                code: 'FACULTY_CODE_UNAVAILABLE',
                message: 'Faculty registration is not enabled on this server yet.',
              },
            });
            return;
          }
          if (data.facultyInviteCode !== appEnv.FACULTY_INVITE_CODE) {
            res.status(403).json({
              error: {
                code: 'INVALID_FACULTY_CODE',
                message: 'The faculty invite code is invalid.',
              },
            });
            return;
          }
        }

        const existing = await userStore.findByEmail(data.email);
        if (existing) {
          res.status(409).json({
            error: {
              code: 'EMAIL_TAKEN',
              message: 'An account with this email already exists.',
            },
          });
          return;
        }

        const passwordHash = await bcrypt.hash(data.password, 10);
        const rawVerifyToken = crypto.randomBytes(24).toString('hex');
        const pseudonym = await generateUniquePseudonym(userStore);

        const created = await userStore.create({
          email: data.email,
          passwordHash,
          role: data.role,
          verifyTokenHash: hashToken(rawVerifyToken),
          profile: {
            name: data.name,
            college: data.college,
            department: data.department,
            semester: data.semester,
            schoolMedium: data.schoolMedium,
            displayMode: 'pseudonym',
            enrolledSubjects: [],
          },
          pseudonym,
          avatar: 'circuit',
          consents: {
            isAdultConfirmed: data.consents.isAdultConfirmed,
            audioProcessing: data.consents.audioProcessing,
            analytics: data.consents.analytics,
            transparencyAcknowledged: data.consents.transparencyAcknowledged,
            updatedAt: new Date().toISOString(),
          },
        });

        await emailService.send({
          to: created.email,
          subject: 'Verify your Thunivu account',
          text: `Open this link to verify your account: ${appEnv.CLIENT_URL}/verify?token=${rawVerifyToken}`,
        });

        issueAuthCookie(res, appEnv, { id: created.id, role: created.role });
        res.status(201).json({
          user: toPublicUser(created),
          demoNotice,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/login',
    authRateLimit,
    requireCsrf,
    async (req, res: Response<AuthResponse | ApiError>, next) => {
      try {
        const parsed = LoginRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid login details.',
            },
          });
          return;
        }

        const user = await userStore.findByEmail(parsed.data.email);
        if (!user) {
          res.status(401).json({
            error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
          });
          return;
        }

        const match = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!match) {
          res.status(401).json({
            error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
          });
          return;
        }

        issueAuthCookie(res, appEnv, { id: user.id, role: user.role });
        res.json({
          user: toPublicUser(user),
          demoNotice,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post('/logout', requireCsrf, (_req, res) => {
    clearAuthCookie(res, appEnv);
    res.json({ ok: true });
  });

  router.post(
    '/verify',
    authRateLimit,
    requireCsrf,
    async (req, res: Response<{ ok: boolean } | ApiError>, next) => {
      try {
        const parsed = VerifyEmailRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Verification token is missing or invalid.' },
          });
          return;
        }

        const user = await userStore.findByVerifyTokenHash(hashToken(parsed.data.token));
        if (!user) {
          res.status(400).json({
            error: { code: 'INVALID_TOKEN', message: 'Verification link is invalid or already used.' },
          });
          return;
        }

        await userStore.updateById(user.id, { emailVerified: true, verifyTokenHash: null });
        res.json({ ok: true });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/reset/request',
    authRateLimit,
    requireCsrf,
    async (req, res: Response<{ ok: boolean; message: string } | ApiError>, next) => {
      try {
        const parsed = PasswordResetRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: { code: 'VALIDATION_ERROR', message: 'Enter a valid email address.' },
          });
          return;
        }

        const user = await userStore.findByEmail(parsed.data.email);
        if (user) {
          const rawToken = crypto.randomBytes(24).toString('hex');
          await userStore.updateById(user.id, {
            resetTokenHash: hashToken(rawToken),
            resetTokenExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
          });
          await emailService.send({
            to: user.email,
            subject: 'Reset your Thunivu password',
            text: `Open this link to reset your password: ${appEnv.CLIENT_URL}/reset?token=${rawToken}`,
          });
        }

        // Always return the same message to prevent account enumeration.
        res.json({
          ok: true,
          message:
            emailService.mode === 'mock'
              ? 'Demo response: if that email exists, a password reset link would be sent.'
              : 'If an account matches that email, a password reset link has been sent.',
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/reset/confirm',
    authRateLimit,
    requireCsrf,
    async (req, res: Response<{ ok: boolean } | ApiError>, next) => {
      try {
        const parsed = PasswordResetConfirmSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid reset request.',
            },
          });
          return;
        }

        const user = await userStore.findByResetTokenHash(hashToken(parsed.data.token));
        if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt.getTime() < Date.now()) {
          res.status(400).json({
            error: { code: 'INVALID_TOKEN', message: 'Reset link is invalid or has expired.' },
          });
          return;
        }

        const passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
        await userStore.updateById(user.id, {
          passwordHash,
          resetTokenHash: null,
          resetTokenExpiresAt: null,
        });
        res.json({ ok: true });
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/me',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response<AuthResponse | ApiError>, next) => {
      try {
        const user = await userStore.findById(req.auth!.userId);
        if (!user) {
          clearAuthCookie(res, appEnv);
          res.status(401).json({
            error: { code: 'UNAUTHORIZED', message: 'Account not found. Please sign in again.' },
          });
          return;
        }
        res.json({ user: toPublicUser(user), demoNotice });
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/profile',
    requireAuth,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response<AuthResponse | ApiError>, next) => {
      try {
        const parsed = UpdateProfileRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Invalid profile details.',
            },
          });
          return;
        }

        const data = parsed.data;
        if (data.pseudonym) {
          const taken = await userStore.isPseudonymTaken(data.pseudonym, req.auth!.userId);
          if (taken) {
            res.status(409).json({
              error: {
                code: 'PSEUDONYM_TAKEN',
                message: 'That pseudonym is already in use. Try another one.',
              },
            });
            return;
          }
        }

        const updated = await userStore.updateById(req.auth!.userId, {
          pseudonym: data.pseudonym,
          avatar: data.avatar,
          baselineConfidence: data.baselineConfidence,
          onboardingComplete: true,
          profile: {
            ...(data.displayMode !== undefined ? { displayMode: data.displayMode } : {}),
            ...(data.enrolledSubjects !== undefined
              ? { enrolledSubjects: data.enrolledSubjects }
              : {}),
          },
          consents: data.consents,
        });

        if (!updated) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Account not found.' },
          });
          return;
        }

        res.json({ user: toPublicUser(updated), demoNotice });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/socket-token',
    requireAuth,
    requireCsrf,
    (req: AuthenticatedRequest, res: Response<SocketTokenResponse>) => {
      const token = signSocketToken(appEnv, {
        id: req.auth!.userId,
        role: req.auth!.role,
      });
      res.json({ token, expiresInSeconds: 60 });
    },
  );

  // GET /api/auth/export-data — DPDP self-service export (strictly own data, ZERO peer PII / giver IDs)
  router.get(
    '/export-data',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response, next) => {
      try {
        const userId = req.auth!.userId;
        const user = await userStore.findById(userId);
        if (!user) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Account not found.' },
          });
          return;
        }

        const sessions = sessionStore ? await sessionStore.listSessionsForUser(userId) : [];
        const ownSpeakingTurns = sessions.flatMap((s) =>
          s.turns
            .filter((t) => t.userId === userId)
            .map((t) => ({
              sessionId: s.roomId,
              subjectCode: s.subjectCode,
              roundNumber: t.roundNumber,
              role: t.role,
              text: t.text,
              durationSeconds: t.durationSeconds,
              createdAt: t.createdAt ?? s.startedAt,
            })),
        );

        const publicBadges = sessionStore
          ? await sessionStore.listPublicBadgesForRecipient(userId)
          : [];
        const badgeCounts = BADGE_CATALOGUE.map((b) => ({
          badgeTypeId: b.id,
          label_en: b.label_en,
          count: publicBadges.filter((p) => p.badgeTypeId === b.id).length,
        }));

        const rawVivas = vivaStore ? await vivaStore.listSessionsForUser(userId) : [];
        const privateVivas = rawVivas.map((v) => ({
          id: v.id,
          subjectCode: v.subjectCode,
          unitId: v.unitId,
          topicTitle: v.topicTitle,
          difficulty: v.difficulty,
          mode: v.mode,
          status: v.status,
          confidencePre: v.confidencePre,
          confidencePost: v.confidencePost,
          startedAt: v.startedAt,
          endedAt: v.endedAt,
          turns: v.turns,
          summary: v.summary,
        }));

        const wordBank = wordBankStore ? await wordBankStore.list(userId) : [];
        const warmups = warmupStore ? await warmupStore.getStats(userId) : {
          recentCountThisWeek: 0,
          totalCompleted: 0,
        };
        const minutesSummaries = minutesStore
          ? await minutesStore.listSummariesForUser(userId)
          : [];

        res.setHeader('Content-Disposition', 'attachment; filename="thunivu-my-data.json"');
        res.json({
          exportedAt: new Date().toISOString(),
          profile: toPublicUser(user),
          ownSpeakingTurns,
          vivaSessions: privateVivas,
          wordBank,
          warmupStats: warmups,
          minutesSummaries,
          badgeCounts,
          privacyNote:
            'Contains only your own data. No peer turns, peer emails, or badge giver IDs are included.',
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // DELETE /api/auth/me — DPDP account deletion / consent withdrawal
  router.delete(
    '/me',
    requireAuth,
    requireCsrf,
    async (req: AuthenticatedRequest, res: Response<{ deleted: true } | ApiError>, next) => {
      try {
        const parsed = DeleteAccountSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: {
              code: 'VALIDATION_ERROR',
              message: parsed.error.issues[0]?.message ?? 'Password confirmation is required.',
            },
          });
          return;
        }

        const user = await userStore.findById(req.auth!.userId);
        if (!user) {
          res.status(404).json({
            error: { code: 'NOT_FOUND', message: 'Account not found.' },
          });
          return;
        }

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) {
          res.status(401).json({
            error: { code: 'INVALID_PASSWORD', message: 'Password did not match.' },
          });
          return;
        }

        await Promise.all([
          vivaStore?.deleteAllForUser(user.id),
          wordBankStore?.deleteAllForUser(user.id),
          warmupStore?.deleteAllForUser(user.id),
          minutesStore?.deleteAllForUser(user.id),
          userStore.deleteById(user.id),
        ]);

        clearAuthCookie(res, appEnv);
        res.json({ deleted: true });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
