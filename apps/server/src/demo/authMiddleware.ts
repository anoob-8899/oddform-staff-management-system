import type { NextFunction, Request, Response } from 'express';
import type { DemoUser, UserRole } from '@oddform/types';
import { ApiError } from '../middleware/index.js';
import { isDemoModeEnabled } from './demoAccounts.js';
import { demoStore } from './demoStore.js';

export interface AuthenticatedRequest extends Request {
  authUser?: DemoUser;
  authToken?: string;
  authExpiresAt?: string;
}

export function requireDemoMode(_req: Request, _res: Response, next: NextFunction): void {
  if (!isDemoModeEnabled()) {
    next(
      new ApiError(
        403,
        'DEMO_MODE_DISABLED',
        'Demonstration authentication is disabled. Set DEMO_MODE=true in a non-production environment.',
      ),
    );
    return;
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new ApiError(401, 'UNAUTHORIZED', 'Authentication token is required'));
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    next(new ApiError(401, 'UNAUTHORIZED', 'Authentication token is required'));
    return;
  }

  const session = demoStore.validateSession(token);
  if (!session) {
    next(new ApiError(401, 'SESSION_INVALID', 'Session is invalid or has expired'));
    return;
  }

  req.authUser = session.user;
  req.authToken = token;
  req.authExpiresAt = new Date(session.expiresAt).toISOString();
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new ApiError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.authUser.role)) {
      next(
        new ApiError(
          403,
          'FORBIDDEN',
          `Role ${req.authUser.role} is not permitted to access this resource`,
        ),
      );
      return;
    }

    next();
  };
}
