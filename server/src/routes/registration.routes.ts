import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { CSRF_COOKIE_NAME, SESSION_COOKIE_NAME } from '../lib/security.js';
import { optionalAuth } from '../middleware/auth.js';
import { integrityEventRateLimiter, registerRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import {
  listSessionEventsForStudent,
  recordIntegrityEvent,
  submitStudentEventExplanation,
} from '../services/integrity.service.js';
import {
  autoEndAssessmentSession,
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

const autoEndBodySchema = z
  .object({
    reason: z.string().trim().max(240).optional(),
    answersByAssessmentId: z
      .record(z.string(), z.record(z.string(), z.number().int().min(0).max(10)))
      .optional(),
  })
  .strict();

const recordEventBodySchema = z
  .object({
    eventType: z.enum([
      'ASSESSMENT_STARTED',
      'CAMERA_DISCONNECTED',
      'ZERO_PERSON_WARNING',
      'MULTIPLE_PEOPLE_WARNING',
      'DETECTION_UNAVAILABLE',
      'HEAD_MOVEMENT_PATTERN',
      'HEAD_ORIENTATION_REMINDER',
      'FACE_DETECTION_UNAVAILABLE',
      'VISIBILITY_HIDDEN',
      'ASSESSMENT_TAB_HIDDEN',
      'ASSESSMENT_TAB_VISIBLE',
      'WINDOW_BLUR',
      'WINDOW_FOCUS',
      'FULLSCREEN_ENTER',
      'FULLSCREEN_EXIT',
    ]),
    assessmentId: z.string().min(1).optional(),
    description: z.string().trim().max(280).optional(),
    metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  })
  .strict();

const explanationParamsSchema = z.object({
  sessionId: z.string().min(1),
  eventId: z.string().min(1),
});

const explanationBodySchema = z
  .object({
    explanation: z.string().trim().min(3, 'Please provide a brief explanation').max(600),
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
  '/sessions/:sessionId/auto-end',
  validateRequest({ params: sessionIdParams, body: autoEndBodySchema }),
  async (req, res, next) => {
    try {
      const result = await autoEndAssessmentSession(
        paramStr(req.params.sessionId),
        req.body.reason ||
          'Assessment automatically ended because another browser tab was opened during the test.',
        req.body.answersByAssessmentId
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

registrationRouter.post(
  '/sessions/:sessionId/events',
  integrityEventRateLimiter,
  optionalAuth,
  validateRequest({ params: sessionIdParams, body: recordEventBodySchema }),
  async (req, res, next) => {
    try {
      const result = await recordIntegrityEvent({
        assessmentSessionId: paramStr(req.params.sessionId),
        assessmentId: req.body.assessmentId,
        eventType: req.body.eventType,
        description: req.body.description,
        metadata: req.body.metadata,
        requesterUserId: req.user?.id,
      });
      res.status(result.deduplicated ? 200 : 201).json({
        success: true,
        deduplicated: result.deduplicated,
        event: result.event,
      });
    } catch (err) {
      next(err);
    }
  }
);

registrationRouter.get(
  '/sessions/:sessionId/events',
  optionalAuth,
  validateRequest({ params: sessionIdParams }),
  async (req, res, next) => {
    try {
      const events = await listSessionEventsForStudent({
        assessmentSessionId: paramStr(req.params.sessionId),
        requesterUserId: req.user?.id,
        requesterRole: req.user?.role,
      });
      res.status(200).json({
        success: true,
        events,
      });
    } catch (err) {
      next(err);
    }
  }
);

registrationRouter.post(
  '/sessions/:sessionId/events/:eventId/explanation',
  integrityEventRateLimiter,
  optionalAuth,
  validateRequest({ params: explanationParamsSchema, body: explanationBodySchema }),
  async (req, res, next) => {
    try {
      const event = await submitStudentEventExplanation({
        assessmentSessionId: paramStr(req.params.sessionId),
        eventId: paramStr(req.params.eventId),
        explanation: req.body.explanation,
        requesterUserId: req.user?.id,
        requesterRole: req.user?.role,
      });
      res.status(200).json({
        success: true,
        event,
      });
    } catch (err) {
      next(err);
    }
  }
);
