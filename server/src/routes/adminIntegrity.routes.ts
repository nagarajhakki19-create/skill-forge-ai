import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  listAdminIntegritySummary,
  listAdminSessionEvents,
  purgeResolvedEventsOlderThan,
  reviewIntegrityEvent,
} from '../services/integrity.service.js';

function paramStr(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

const sessionParamsSchema = z.object({ sessionId: z.string().min(1) });
const eventParamsSchema = z.object({ eventId: z.string().min(1) });

const reviewBodySchema = z
  .object({
    reviewStatus: z.enum(['PENDING', 'REVIEWED', 'NEEDS_FOLLOW_UP', 'DISMISSED']),
    reviewerNotes: z.string().trim().max(600).optional(),
  })
  .strict();

const purgeBodySchema = z
  .object({
    retentionDays: z.coerce.number().int().min(30).max(365).default(90),
  })
  .strict();

export const adminIntegrityRouter = Router();
adminIntegrityRouter.use(requireAuth, requireRole('ADMIN'));

adminIntegrityRouter.get('/summary', async (_req, res, next) => {
  try {
    const sessions = await listAdminIntegritySummary();
    res.status(200).json({
      success: true,
      data: { sessions },
    });
  } catch (err) {
    next(err);
  }
});

adminIntegrityRouter.get(
  '/sessions/:sessionId/events',
  validateRequest({ params: sessionParamsSchema }),
  async (req, res, next) => {
    try {
      const detail = await listAdminSessionEvents(paramStr(req.params.sessionId));
      res.status(200).json({
        success: true,
        data: detail,
      });
    } catch (err) {
      next(err);
    }
  }
);

adminIntegrityRouter.patch(
  '/events/:eventId/review',
  requireCsrf,
  validateRequest({ params: eventParamsSchema, body: reviewBodySchema }),
  async (req, res, next) => {
    try {
      const updated = await reviewIntegrityEvent({
        eventId: paramStr(req.params.eventId),
        reviewerId: req.user!.id,
        reviewerRole: req.user!.role,
        reviewStatus: req.body.reviewStatus,
        reviewerNotes: req.body.reviewerNotes,
      });
      res.status(200).json({
        success: true,
        message: `Integrity event marked ${updated.reviewStatus}`,
        data: { event: updated },
      });
    } catch (err) {
      next(err);
    }
  }
);

adminIntegrityRouter.get('/audit-logs', async (_req, res, next) => {
  try {
    const rows = await prisma.moderationAuditLog.findMany({
      where: { action: { startsWith: 'INTEGRITY_EVENT_' } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.status(200).json({
      success: true,
      data: {
        logs: rows.map((r) => ({
          id: r.id,
          actorId: r.actorId,
          actorRole: r.actorRole,
          action: r.action,
          targetId: r.targetId,
          details: r.details,
          createdAt: r.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    next(err);
  }
});

adminIntegrityRouter.post(
  '/retention/purge',
  requireCsrf,
  validateRequest({ body: purgeBodySchema }),
  async (req, res, next) => {
    try {
      const result = await purgeResolvedEventsOlderThan(req.body.retentionDays);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);
