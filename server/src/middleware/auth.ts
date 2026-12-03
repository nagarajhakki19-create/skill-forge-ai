import type { Role } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { ForbiddenError, UnauthorizedError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  hashSessionToken,
  SESSION_COOKIE_NAME,
  timingSafeEqualStrings,
} from '../lib/security.js';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface AuthenticatedSession {
  id: string;
  csrfToken: string;
  expiresAt: Date;
  viaCookie: boolean;
}

function extractSessionToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer.length >= 32) {
      return { token: bearer, viaCookie: false };
    }
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.length >= 32) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      authSession?: AuthenticatedSession;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const { token: rawToken, viaCookie } = extractSessionToken(req);
    if (!rawToken) {
      throw new UnauthorizedError('Authentication required');
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
      throw new UnauthorizedError('Session is invalid or has expired');
    }

    req.user = {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: session.user.role,
    };
    req.authSession = {
      id: session.id,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
      viaCookie,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const { token: rawToken, viaCookie } = extractSessionToken(req);
    if (!rawToken) {
      return next();
    }

    const tokenHash = hashSessionToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (session && session.revokedAt === null && session.expiresAt > new Date()) {
      req.user = {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        role: session.user.role,
      };
      req.authSession = {
        id: session.id,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
        viaCookie,
      };
    }
  } catch {
    // Ignore optional auth lookup failures
  }
  next();
}

export function requireRole(...allowedRoles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError('Insufficient permissions for this resource'));
    }
    next();
  };
}

export function requireCsrf(req: Request, _res: Response, next: NextFunction) {
  const origin = req.get('origin');
  if (origin && !env.corsOrigin.includes(origin)) {
    return next(new ForbiddenError('Request origin is not allowed'));
  }

  if (!req.authSession) {
    return next(new UnauthorizedError('Authentication required'));
  }

  if (!req.authSession.viaCookie) {
    return next();
  }

  const headerToken = req.get('x-csrf-token');
  if (!headerToken || !timingSafeEqualStrings(headerToken, req.authSession.csrfToken)) {
    return next(
      new ForbiddenError('Invalid or missing CSRF token')
    );
  }

  next();
}
