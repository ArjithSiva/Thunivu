import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { ApiError, UserRole } from '@thunivu/shared';
import type { AppEnv } from '../config/env.js';

export const AUTH_COOKIE_NAME = 'thunivu_token';

const FALLBACK_DEV_SECRET = crypto.randomBytes(32).toString('hex');

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  purpose: 'session' | 'socket';
}

function getSigningSecret(appEnv: AppEnv): string {
  if (appEnv.JWT_SECRET && appEnv.JWT_SECRET.length >= 16) {
    return appEnv.JWT_SECRET;
  }
  if (appEnv.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set (min 16 chars) in production.');
  }
  return FALLBACK_DEV_SECRET;
}

export function issueAuthCookie(
  res: Response,
  appEnv: AppEnv,
  user: { id: string; role: UserRole },
): void {
  const token = jwt.sign(
    { sub: user.id, role: user.role, purpose: 'session' } satisfies AuthTokenPayload,
    getSigningSecret(appEnv),
    { expiresIn: '7d' },
  );

  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: appEnv.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res: Response, appEnv: AppEnv): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: appEnv.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

export function signSocketToken(appEnv: AppEnv, user: { id: string; role: UserRole }): string {
  return jwt.sign(
    { sub: user.id, role: user.role, purpose: 'socket' } satisfies AuthTokenPayload,
    getSigningSecret(appEnv),
    { expiresIn: 60 },
  );
}

export function verifyAuthToken(appEnv: AppEnv, token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getSigningSecret(appEnv)) as Partial<AuthTokenPayload>;
    if (
      typeof decoded.sub === 'string' &&
      (decoded.role === 'student' || decoded.role === 'faculty' || decoded.role === 'admin') &&
      (decoded.purpose === 'session' || decoded.purpose === 'socket')
    ) {
      return decoded as AuthTokenPayload;
    }
    return null;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    role: UserRole;
  };
}

export function createRequireAuth(appEnv: AppEnv) {
  return (req: AuthenticatedRequest, res: Response<ApiError>, next: NextFunction): void => {
    const token = req.cookies?.[AUTH_COOKIE_NAME] as string | undefined;
    if (!token) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Please sign in to continue.' },
      });
      return;
    }

    const payload = verifyAuthToken(appEnv, token);
    if (!payload || payload.purpose !== 'session') {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'Your session has expired. Please sign in again.' },
      });
      return;
    }

    req.auth = { userId: payload.sub, role: payload.role };
    next();
  };
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response<ApiError>, next: NextFunction): void => {
    if (!req.auth || !allowedRoles.includes(req.auth.role)) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You do not have permission to access this resource.' },
      });
      return;
    }
    next();
  };
}

export const requireFaculty = requireRole('faculty', 'admin');
