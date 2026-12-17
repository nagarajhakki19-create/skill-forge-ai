import { Router } from 'express';
import { z } from 'zod';
import { NotFoundError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { checkMdebertaServiceHealth } from '../services/mdebertaClient.service.js';
import { recordModerationAudit } from '../services/safeConnect.service.js';

function paramStr(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

const incidentParamsSchema = z.object({ incidentId: z.string().min(1) });
const userParamsSchema = z.object({ id: z.string().min(1) });

const decisionBodySchema = z
  .object({
    decision: z.enum([
      'APPROVE_RELEASE',
      'KEEP_BLOCKED',
      'MARK_REVIEWED',
      'DISMISS_FALSE_POSITIVE',
      'CONFIRM_VIOLATION',
    ]),
    notes: z.string().trim().max(1000).default(''),
  })
  .strict();

const restrictBodySchema = z
  .object({
    restrictionType: z.enum(['MESSAGING_SUSPENDED', 'ACCOUNT_RESTRICTED', 'WARNING_ISSUED']),
    reason: z.string().trim().min(3).max(500),
    durationHours: z.coerce.number().min(0.25).max(720).default(24),
  })
  .strict();

export const adminModerationRouter = Router();
adminModerationRouter.use(requireAuth, requireRole('ADMIN'));

function formatIncident(row: {
  id: string;
  messageId: string | null;
  conversationId: string;
  reporterId: string | null;
  recipientId: string | null;
  reportedUserId: string;
  category: string;
  mlCategory: string | null;
  severity: string;
  detectionConfidence: number | null;
  urgent: boolean;
  acknowledgedByAdmin: boolean;
  status: string;
  evidencePreview: string;
  appealNote: string | null;
  reviewNotes: string | null;
  reviewedById: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    message_id: row.messageId,
    conversation_id: row.conversationId,
    reporter_id: row.reporterId ?? 'SYSTEM',
    recipient_id: row.recipientId,
    reported_user_id: row.reportedUserId,
    category: row.category,
    ml_category: row.mlCategory ?? row.category,
    severity: row.severity,
    detection_confidence: row.detectionConfidence,
    urgent: row.urgent,
    acknowledged_by_admin: row.acknowledgedByAdmin,
    status: row.status,
    evidence_preview: row.evidencePreview,
    appeal_note: row.appealNote,
    review_notes: row.reviewNotes,
    reviewed_by: row.reviewedById,
    reviewed_at: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    created_at: row.createdAt.toISOString(),
  };
}

adminModerationRouter.get('/incidents', async (_req, res, next) => {
  try {
    const [rows, mlHealth] = await Promise.all([
      prisma.moderationIncident.findMany({
        orderBy: [{ urgent: 'desc' }, { createdAt: 'desc' }],
        take: 100,
      }),
      checkMdebertaServiceHealth(),
    ]);
    const urgentCount = rows.filter(
      (r) => (r.urgent || r.severity === 'CRITICAL') && r.status === 'OPEN'
    ).length;
    res.status(200).json({
      success: true,
      urgentCount,
      mlServiceHealth: mlHealth,
      incidents: rows.map(formatIncident),
    });
  } catch (err) {
    next(err);
  }
});

// Restricted moderator access: only exposes evidence linked to a specific incident
adminModerationRouter.get(
  '/incidents/:incidentId/context',
  validateRequest({ params: incidentParamsSchema }),
  async (req, res, next) => {
    try {
      const incidentId = paramStr(req.params.incidentId);
      const incident = await prisma.moderationIncident.findUnique({
        where: { id: incidentId },
        include: {
          message: {
            select: {
              id: true,
              senderId: true,
              body: true,
              moderationStatus: true,
              moderationReason: true,
              linkScansJson: true,
              attachmentJson: true,
              createdAt: true,
            },
          },
          reportedUser: { select: { id: true, name: true, email: true } },
        },
      });
      if (!incident) {
        throw new NotFoundError('Moderation incident not found');
      }

      await recordModerationAudit({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'VIEW_INCIDENT_CONTEXT',
        targetId: incident.id,
        details: 'Admin viewed incident-scoped moderation evidence',
      });

      res.status(200).json({
        success: true,
        incident: formatIncident(incident),
        reportedUser: incident.reportedUser,
        flaggedMessage: incident.message,
      });
    } catch (err) {
      next(err);
    }
  }
);

adminModerationRouter.post(
  '/incidents/:incidentId/decision',
  requireCsrf,
  validateRequest({ params: incidentParamsSchema, body: decisionBodySchema }),
  async (req, res, next) => {
    try {
      const incidentId = paramStr(req.params.incidentId);
      const incident = await prisma.moderationIncident.findUnique({
        where: { id: incidentId },
      });
      if (!incident) {
        throw new NotFoundError('Moderation incident not found');
      }

      const decision = req.body.decision;
      const isRelease =
        decision === 'APPROVE_RELEASE' || decision === 'DISMISS_FALSE_POSITIVE';
      const isReviewOnly = decision === 'MARK_REVIEWED';
      const nextStatus =
        decision === 'APPROVE_RELEASE'
          ? 'RELEASED'
          : decision === 'DISMISS_FALSE_POSITIVE'
            ? 'DISMISSED'
            : decision === 'MARK_REVIEWED'
              ? 'REVIEWED'
              : 'CONFIRMED_BLOCK';

      await prisma.$transaction(async (tx) => {
        await tx.moderationIncident.update({
          where: { id: incidentId },
          data: {
            status: nextStatus,
            acknowledgedByAdmin: true,
            reviewedById: req.user!.id,
            reviewNotes: req.body.notes || null,
            reviewedAt: new Date(),
          },
        });

        if (incident.messageId && !isReviewOnly) {
          if (isRelease) {
            await tx.message.update({
              where: { id: incident.messageId },
              data: {
                moderationStatus: 'SAFE',
                moderationReason: req.body.notes || 'Released / dismissed false positive by moderator review',
                delivered: true,
              },
            });
            await tx.conversation.update({
              where: { id: incident.conversationId },
              data: { lastMessageAt: new Date() },
            });
            await tx.userRestriction.updateMany({
              where: {
                userId: incident.reportedUserId,
                restrictionType: 'MESSAGING_SUSPENDED',
                active: true,
              },
              data: { active: false },
            });
            if (incident.recipientId) {
              await tx.userBlock.deleteMany({
                where: {
                  blockerId: incident.recipientId,
                  blockedId: incident.reportedUserId,
                },
              });
            }
          } else {
            await tx.message.update({
              where: { id: incident.messageId },
              data: {
                moderationStatus: 'BLOCKED',
                moderationReason: req.body.notes || 'Confirmed blocked by moderator',
                delivered: false,
              },
            });
          }
        }

        await tx.moderationAuditLog.create({
          data: {
            actorId: req.user!.id,
            actorRole: req.user!.role,
            action: `ADMIN_${req.body.decision}`,
            targetId: incidentId,
            details: req.body.notes || `Decision: ${nextStatus}`,
          },
        });
      });

      res.status(200).json({
        success: true,
        ok: true,
        status: nextStatus,
      });
    } catch (err) {
      next(err);
    }
  }
);

adminModerationRouter.get('/links', async (_req, res, next) => {
  try {
    const incidents = await prisma.moderationIncident.findMany({
      where: { category: 'MALICIOUS_LINK' },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.status(200).json({ success: true, links: incidents.map(formatIncident) });
  } catch (err) {
    next(err);
  }
});

adminModerationRouter.get('/files', async (_req, res, next) => {
  try {
    const incidents = await prisma.moderationIncident.findMany({
      where: { category: 'QUARANTINED_FILE' },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.status(200).json({ success: true, files: incidents.map(formatIncident) });
  } catch (err) {
    next(err);
  }
});

adminModerationRouter.get('/reports', async (_req, res, next) => {
  try {
    const reports = await prisma.messageReport.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        reporter: { select: { id: true, name: true } },
        reportedUser: { select: { id: true, name: true } },
      },
    });
    res.status(200).json({ success: true, reports });
  } catch (err) {
    next(err);
  }
});

adminModerationRouter.get('/appeals', async (_req, res, next) => {
  try {
    const appeals = await prisma.moderationIncident.findMany({
      where: { status: 'APPEALED' },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    res.status(200).json({ success: true, appeals: appeals.map(formatIncident) });
  } catch (err) {
    next(err);
  }
});

adminModerationRouter.get('/restrictions', async (_req, res, next) => {
  try {
    const restrictions = await prisma.userRestriction.findMany({
      where: { active: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { id: true, name: true, email: true } },
      },
    });
    res.status(200).json({ success: true, restrictions });
  } catch (err) {
    next(err);
  }
});

adminModerationRouter.post(
  '/users/:id/restrict',
  requireCsrf,
  validateRequest({ params: userParamsSchema, body: restrictBodySchema }),
  async (req, res, next) => {
    try {
      const targetUserId = paramStr(req.params.id);
      const target = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true },
      });
      if (!target) {
        throw new NotFoundError('Target user not found');
      }

      const expiresAt = new Date(Date.now() + req.body.durationHours * 3600 * 1000);
      const restriction = await prisma.userRestriction.create({
        data: {
          userId: targetUserId,
          restrictedById: req.user!.id,
          restrictionType: req.body.restrictionType,
          reason: req.body.reason,
          active: true,
          expiresAt,
        },
      });

      await recordModerationAudit({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: `USER_RESTRICTED_${req.body.restrictionType}`,
        targetId: targetUserId,
        details: `${req.body.reason} (duration=${req.body.durationHours}h, expires=${expiresAt.toISOString()})`,
      });

      res.status(201).json({ success: true, restriction });
    } catch (err) {
      next(err);
    }
  }
);

adminModerationRouter.post(
  '/restrictions/:id/revoke',
  requireCsrf,
  validateRequest({ params: userParamsSchema }),
  async (req, res, next) => {
    try {
      const restrictionId = paramStr(req.params.id);
      const existing = await prisma.userRestriction.findUnique({ where: { id: restrictionId } });
      if (!existing) {
        throw new NotFoundError('Restriction not found');
      }
      const updated = await prisma.userRestriction.update({
        where: { id: restrictionId },
        data: { active: false },
      });
      await recordModerationAudit({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'USER_RESTRICTION_REVOKED',
        targetId: existing.userId,
        details: `Admin lifted restriction ${restrictionId}`,
      });
      res.status(200).json({ success: true, restriction: updated });
    } catch (err) {
      next(err);
    }
  }
);

adminModerationRouter.get('/audit-logs', async (_req, res, next) => {
  try {
    const rows = await prisma.moderationAuditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    const logs = rows.map((r) => ({
      id: r.id,
      actor_id: r.actorId,
      actor_role: r.actorRole,
      action: r.action,
      target_id: r.targetId,
      details: r.details,
      created_at: r.createdAt.toISOString(),
    }));
    res.status(200).json({ success: true, logs });
  } catch (err) {
    next(err);
  }
});
