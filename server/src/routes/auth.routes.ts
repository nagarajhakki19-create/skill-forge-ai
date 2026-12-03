import { Router, type Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { CSRF_COOKIE_NAME, SESSION_COOKIE_NAME } from '../lib/security.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { loginRateLimiter, registerRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import {
  getAuthenticatedUser,
  loginUser,
  logoutSession,
  registerStudent,
} from '../services/auth.service.js';

export const authRouter = Router();

// .strict() rejects any unexpected fields such as client-supplied `role`
const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Valid email address is required').max(200),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password cannot exceed 128 characters'),
    college: z.string().trim().min(2, 'College / University is required').max(160),
    department: z.string().trim().min(2, 'Department is required').max(120),
    bio: z.string().trim().max(500).optional(),
    interests: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
    knownSkills: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    learningGoals: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  })
  .strict();

const loginSchema = z
  .object({
    email: z.string().trim().email('Valid email address is required'),
    password: z.string().min(1, 'Password is required').max(128),
    portal: z.enum(['student', 'admin']).optional(),
    portalRole: z.enum(['STUDENT', 'ADMIN']).optional(),
    rememberMe: z.boolean().optional(),
  })
  .strict();

function setSessionCookies(
  res: Response,
  sessionToken: string,
  csrfToken: string,
  maxAgeMs: number
) {
  res.cookie(SESSION_COOKIE_NAME, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProduction,
    maxAge: maxAgeMs,
    path: '/',
  });
  res.cookie(CSRF_COOKIE_NAME, csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.isProduction,
    maxAge: maxAgeMs,
    path: '/',
  });
}

function clearSessionCookies(res: Response) {
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProduction,
    path: '/',
  });
  res.clearCookie(CSRF_COOKIE_NAME, {
    httpOnly: false,
    sameSite: 'lax',
    secure: env.isProduction,
    path: '/',
  });
}

authRouter.post(
  '/register',
  registerRateLimiter,
  validateRequest({ body: registerSchema }),
  async (req, res, next) => {
    try {
      const result = await registerStudent(req.body, {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });
      setSessionCookies(res, result.sessionToken, result.csrfToken, result.maxAgeMs);
      res.status(201).json({
        success: true,
        message: 'Student account created successfully',
        data: {
          user: result.user,
          csrfToken: result.csrfToken,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/login',
  loginRateLimiter,
  validateRequest({ body: loginSchema }),
  async (req, res, next) => {
    try {
      const normalizedPortal =
        req.body.portal ??
        (req.body.portalRole === 'ADMIN'
          ? 'admin'
          : req.body.portalRole === 'STUDENT'
            ? 'student'
            : undefined);
      const result = await loginUser(
        {
          email: req.body.email,
          password: req.body.password,
          portal: normalizedPortal,
          rememberMe: req.body.rememberMe,
        },
        {
          ipAddress: req.ip,
          userAgent: req.get('user-agent'),
        }
      );
      setSessionCookies(res, result.sessionToken, result.csrfToken, result.maxAgeMs);
      res.status(200).json({
        success: true,
        message: 'Authenticated successfully',
        token: result.sessionToken,
        student: {
          id: result.user.id,
          fullName: result.user.name,
          email: result.user.email,
          role: result.user.role,
          canAccessAdmin: result.user.role === 'ADMIN',
        },
        data: {
          user: result.user,
          csrfToken: result.csrfToken,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post('/logout', requireAuth, requireCsrf, async (req, res, next) => {
  try {
    await logoutSession(req.authSession!.id);
    clearSessionCookies(res);
    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await getAuthenticatedUser(req.user!.id);
    res.status(200).json({
      success: true,
      authenticated: true,
      user: {
        ...user,
        fullName: user.name,
        canAccessAdmin: user.role === 'ADMIN',
      },
      data: {
        user,
        csrfToken: req.authSession!.csrfToken,
      },
    });
  } catch (err) {
    next(err);
  }
});
