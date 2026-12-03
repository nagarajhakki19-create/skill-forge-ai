import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { CSRF_COOKIE_NAME, SESSION_COOKIE_NAME } from '../lib/security.js';
import { registerRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import {
  completeRegistrationSession,
  createRegistrationSession,
  getRegistrationSessionBundle,
  saveAssessmentProgress,
  submitDomainAssessment,
  updateCameraStatus,
} from '../services/registration.service.js';

function paramStr(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

const sessionIdParams = z.object({ sessionId: z.string().min(1) });
const assessmentParams = z.object({
  sessionId: z.string().min(1),
  assessmentId: z.string().min(1),
});

const createSessionSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(120),
    email: z.string().trim().email('Valid email is required').max(200),
    password: z.string().min(8, 'Password must be at least 8 characters').max(128),
    college: z.string().trim().min(2, 'College is required').max(160),
    department: z.string().trim().min(2, 'Department is required').max(120),
    academicYear: z.string().trim().min(1, 'Academic year is required').max(40),
    knownSkills: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
    learningGoals: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
    questionCount: z.coerce.number().int().min(5).max(10).default(10),
    termsAccepted: z.boolean(),
  })
  .strict();

const cameraSchema = z
  .object({
    cameraStatus: z.enum(['GRANTED', 'DENIED_ALTERNATIVE', 'UNAVAILABLE_ALTERNATIVE']),
  })
  .strict();

const answersSchema = z
  .object({
    answers: z.record(z.string(), z.number().int().min(0).max(10)),
  })
  .strict();

export const registrationRouter = Router();

registrationRouter.post(
  '/sessions',
  registerRateLimiter,
  validateRequest({ body: createSessionSchema }),
  async (req, res, next) => {
    try {
      const bundle = await createRegistrationSession(req.body);
      res.status(201).json({
        success: true,
        ...bundle,
      });
    } catch (err) {
      next(err);
    }
  }
);

registrationRouter.get(
  '/sessions/:sessionId',
  validateRequest({ params: sessionIdParams }),
  async (req, res, next) => {
    try {
      const bundle = await getRegistrationSessionBundle(paramStr(req.params.sessionId));
      res.status(200).json({
        success: true,
        ...bundle,
      });
    } catch (err) {
      next(err);
    }
  }
);

registrationRouter.post(
  '/sessions/:sessionId/camera',
  validateRequest({ params: sessionIdParams, body: cameraSchema }),
  async (req, res, next) => {
    try {
      const result = await updateCameraStatus(
        paramStr(req.params.sessionId),
        req.body.cameraStatus
      );
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err) {
      next(err);
    }
  }
);

registrationRouter.put(
  '/sessions/:sessionId/assessments/:assessmentId/progress',
  validateRequest({ params: assessmentParams, body: answersSchema }),
  async (req, res, next) => {
    try {
      const result = await saveAssessmentProgress(
        paramStr(req.params.sessionId),
        paramStr(req.params.assessmentId),
        req.body.answers
      );
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err) {
      next(err);
    }
  }
);

registrationRouter.post(
  '/sessions/:sessionId/assessments/:assessmentId/submit',
  validateRequest({ params: assessmentParams, body: answersSchema }),
  async (req, res, next) => {
    try {
      const result = await submitDomainAssessment(
        paramStr(req.params.sessionId),
        paramStr(req.params.assessmentId),
        req.body.answers
      );
      res.status(200).json({
        success: true,
        ...result,
      });
    } catch (err) {
      next(err);
    }
  }
);

registrationRouter.post(
  '/sessions/:sessionId/complete',
  registerRateLimiter,
  validateRequest({ params: sessionIdParams }),
  async (req, res, next) => {
    try {
      const result = await completeRegistrationSession(paramStr(req.params.sessionId), {
        ipAddress: req.ip,
        userAgent: req.get('user-agent'),
      });

      res.cookie(SESSION_COOKIE_NAME, result.token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.isProduction,
        maxAge: result.maxAgeMs,
        path: '/',
      });
      res.cookie(CSRF_COOKIE_NAME, result.csrfToken, {
        httpOnly: false,
        sameSite: 'lax',
        secure: env.isProduction,
        maxAge: result.maxAgeMs,
        path: '/',
      });

      res.status(201).json({
        success: true,
        status: result.status,
        token: result.token,
        student: result.student,
      });
    } catch (err) {
      next(err);
    }
  }
);
