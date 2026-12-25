import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { ApiError } from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';
import type { RedisAdapter } from '../services/redis.js';

export const CSRF_COOKIE_NAME = 'thunivu_csrf';
export const CSRF_HEADER_NAME = 'x-csrf-token';

export function issueCsrfCookie(res: Response, appEnv: AppEnv): string {
  const token = crypto.randomBytes(24).toString('hex');
  res.cookie(CSRF_COOKIE_NAME, token, {
    httpOnly: false, // readable by client JS to echo in x-csrf-token header
    secure: appEnv.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  });
  return token;
}

export function requireCsrf(req: Request, res: Response<ApiError>, next: NextFunction): void {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }

  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME] as string | undefined;
  const headerToken = req.header(CSRF_HEADER_NAME);

  if (!cookieToken || !headerToken || cookieToken.length !== headerToken.length) {
    res.status(403).json({
      error: {
        code: 'CSRF_INVALID',
        message: 'Security token missing or invalid. Please refresh and try again.',
      },
    });
    return;
  }

  const valid = crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(headerToken));
  if (!valid) {
    res.status(403).json({
      error: {
        code: 'CSRF_INVALID',
        message: 'Security token mismatch. Please refresh and try again.',
      },
    });
    return;
  }

  next();
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
  redis?: RedisAdapter;
}) {
  const buckets = new Map<string, RateBucket>();
  const windowSeconds = Math.max(1, Math.ceil(options.windowMs / 1000));

  return (req: Request, res: Response<ApiError>, next: NextFunction): void => {
    const clientIp = req.ip || 'unknown';
    const key = `rl:${options.keyPrefix}:${clientIp}`;

    const handleDecision = (count: number, retryAfterSec = windowSeconds) => {
      if (count > options.maxRequests) {
        res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
        res.status(429).json({
          error: {
            code: 'RATE_LIMITED',
            message: 'Too many requests. Please wait a moment and try again.',
          },
        });
        return;
      }
      next();
    };

    if (options.redis && options.redis.mode === 'live') {
      options.redis
        .incrWithExpiry(key, windowSeconds)
        .then((count) => handleDecision(count, windowSeconds))
        .catch(() => {
          // Graceful fallback to local memory if Redis is transiently unreachable.
          const now = Date.now();
          const existing = buckets.get(key);
          if (!existing || existing.resetAt <= now) {
            buckets.set(key, { count: 1, resetAt: now + options.windowMs });
            handleDecision(1, windowSeconds);
            return;
          }
          existing.count += 1;
          handleDecision(existing.count, Math.ceil((existing.resetAt - now) / 1000));
        });
      return;
    }

    const now = Date.now();
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      handleDecision(1, windowSeconds);
      return;
    }

    existing.count += 1;
    handleDecision(existing.count, Math.ceil((existing.resetAt - now) / 1000));
  };
}
