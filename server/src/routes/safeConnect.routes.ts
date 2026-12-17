import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { ForbiddenError, NotFoundError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  CSRF_COOKIE_NAME,
  generateCsrfToken,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  SESSION_COOKIE_NAME,
} from '../lib/security.js';
import { requireAuth, requireCsrf } from '../middleware/auth.js';
import { messagingRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import {
  getConversationMessages,
  listConversations,
  retryPendingModerationMessage,
  sendSafeConnectMessage,
} from '../services/messaging.service.js';
import { checkMdebertaServiceHealth } from '../services/mdebertaClient.service.js';
import { recordModerationAudit } from '../services/safeConnect.service.js';
import { blockUser, createSafetyReport, getBlockBlocker, unblockUser } from '../services/safety.service.js';

function paramStr(raw: string | string[]): string {
  return Array.isArray(raw) ? raw[0] : raw;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const convParamsSchema = z.object({ conversationId: z.string().min(1) });
const msgParamsSchema = z.object({ messageId: z.string().min(1) });

const sendBodySchema = z
  .object({
    content: z.string().trim().max(2000).default(''),
    attachment: z
      .object({
        name: z.string().trim().min(1).max(160),
        mimeType: z.string().trim().min(1).max(120),
        sizeBytes: z.number().int().min(0).max(50 * 1024 * 1024),
        sampleText: z.string().max(4000).optional(),
      })
      .nullable()
      .optional(),
    confirmWarning: z.boolean().optional(),
    clientNonce: z.string().max(80).optional(),
  })
  .strict();

const reportBodySchema = z
  .object({
    reason: z.string().trim().min(3).max(200),
    messageId: z.string().min(1).optional(),
  })
  .strict();

const appealBodySchema = z
  .object({
    appealNote: z.string().trim().min(5, 'Appeal note must be at least 5 characters').max(1000),
  })
  .strict();

export const safeConnectRouter = Router();

safeConnectRouter.post('/demo-session', async (req, res, next) => {
  try {
    if (env.isProduction) {
      throw new ForbiddenError('Demo session endpoint is disabled in production');
    }

    const demoEmail = 'safeconnect.demo@skillforge.edu';
    let user = await prisma.user.findUnique({
      where: { email: demoEmail },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!user) {
      const passwordHash = await hashPassword('DemoSafeConnect#2026');
      user = await prisma.user.create({
        data: {
          name: 'SafeConnect Demo Student',
          email: demoEmail,
          passwordHash,
          role: 'STUDENT',
          registrationStatus: 'COMPLETED',
          profile: {
            create: {
              college: 'SkillForge University',
              department: 'Computer Science',
              profileVisibility: 'PUBLIC',
            },
          },
        },
        select: { id: true, name: true, email: true, role: true },
      });
    }

    const rawToken = generateSessionToken();
    const csrfToken = generateCsrfToken();
    const maxAgeMs = 24 * 60 * 60 * 1000;
    await prisma.session.create({
      data: {
        tokenHash: hashSessionToken(rawToken),
        csrfToken,
        userId: user.id,
        ipAddress: req.ip?.slice(0, 64),
        userAgent: req.get('user-agent')?.slice(0, 255),
        expiresAt: new Date(Date.now() + maxAgeMs),
      },
    });

    res.cookie(SESSION_COOKIE_NAME, rawToken, {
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

    res.status(200).json({
      success: true,
      token: rawToken,
      user: { id: user.id, fullName: user.name, role: user.role },
    });
  } catch (err) {
    next(err);
  }
});

safeConnectRouter.use(requireAuth);

safeConnectRouter.get('/moderation-status', async (_req, res, next) => {
  try {
    const health = await checkMdebertaServiceHealth();
    res.status(200).json({ success: true, ...health });
  } catch (err) {
    next(err);
  }
});

safeConnectRouter.get('/conversations', async (req, res, next) => {
  try {
    const items = await listConversations(req.user!.id);
    const conversations = items.map((c) => ({
      id: c.id,
      peer: c.peer
        ? {
            id: c.peer.id,
            fullName: c.peer.name,
            email: '',
            college: c.peer.college,
            department: c.peer.department,
          }
        : null,
      connectionStatus: c.isBlocked ? 'BLOCKED' : 'ACCEPTED',
      blockedBy: c.blockedBy,
      lastMessage: c.lastMessage?.body ?? '',
      lastMessageAt: c.lastMessageAt,
    }));

    res.status(200).json({
      success: true,
      user: {
        id: req.user!.id,
        fullName: req.user!.name,
        role: req.user!.role,
      },
      conversations,
    });
  } catch (err) {
    next(err);
  }
});

safeConnectRouter.get(
  '/conversations/:conversationId/messages',
  validateRequest({ params: convParamsSchema }),
  async (req, res, next) => {
    try {
      const conversationId = paramStr(req.params.conversationId);
      const data = await getConversationMessages(req.user!.id, conversationId, 100);

      const formattedMessages = data.messages.map((m) => ({
        id: m.id,
        conversationId: m.conversationId,
        senderId: m.senderId,
        recipientId: data.conversation.peer?.id ?? '',
        content: m.body,
        moderationStatus: m.moderationStatus,
        moderationCategory: m.moderationCategory,
        moderationSeverity: m.moderationSeverity,
        moderationConfidence: m.moderationConfidence,
        moderationModel: m.moderationModel,
        moderationReason: m.moderationReason,
        appealStatus: m.incidents?.[0]?.status ?? null,
        delivered: m.delivered,
        linkScans: safeJsonParse(m.linkScansJson, []),
        attachment: safeJsonParse(m.attachmentJson, null),
        createdAt: m.createdAt.toISOString(),
      }));

      res.status(200).json({
        success: true,
        conversationId,
        connectionStatus: data.conversation.isBlocked ? 'BLOCKED' : 'ACCEPTED',
        blockedBy: data.conversation.blockedBy,
        messages: formattedMessages,
      });
    } catch (err) {
      next(err);
    }
  }
);

safeConnectRouter.post(
  '/conversations/:conversationId/messages',
  messagingRateLimiter,
  requireCsrf,
  validateRequest({ params: convParamsSchema, body: sendBodySchema }),
  async (req, res, next) => {
    try {
      const conversationId = paramStr(req.params.conversationId);
      const result = await sendSafeConnectMessage({
        userId: req.user!.id,
        conversationId,
        rawBody: req.body.content,
        attachment: req.body.attachment,
        confirmWarning: req.body.confirmWarning,
        clientNonce: req.body.clientNonce,
      });

      const formattedMessage = result.message
        ? {
            id: result.message.id,
            conversationId: result.message.conversationId,
            senderId: result.message.senderId,
            recipientId: result.peerId ?? '',
            content: result.message.body,
            moderationStatus: result.message.moderationStatus,
            moderationCategory: result.message.moderationCategory,
            moderationSeverity: result.message.moderationSeverity,
            moderationConfidence: result.message.moderationConfidence,
            moderationModel: result.message.moderationModel,
            moderationReason: result.message.moderationReason,
            delivered: result.message.delivered,
            linkScans: result.linkScans,
            attachment: result.attachment,
            createdAt: result.message.createdAt.toISOString(),
          }
        : undefined;

      res.status(result.outcome === 'WARNING' ? 200 : 201).json({
        success: true,
        outcome: result.outcome,
        category: result.category,
        severity: result.severity,
        confidence: result.confidence,
        serviceUnavailable: result.serviceUnavailable,
        urgent: result.urgent ?? false,
        temporaryRestrictionApplied: result.temporaryRestrictionApplied,
        profileBlocked: result.profileBlocked,
        reportedToAdmin: result.reportedToAdmin,
        reason: result.reason,
        linkScans: result.linkScans,
        attachment: result.attachment,
        message: formattedMessage,
      });
    } catch (err) {
      next(err);
    }
  }
);

safeConnectRouter.post(
  '/messages/:messageId/retry-moderation',
  messagingRateLimiter,
  requireCsrf,
  validateRequest({ params: msgParamsSchema }),
  async (req, res, next) => {
    try {
      const messageId = paramStr(req.params.messageId);
      const retried = await retryPendingModerationMessage(req.user!.id, messageId);
      res.status(200).json({
        success: true,
        ...retried,
        message: {
          id: retried.message.id,
          conversationId: retried.message.conversationId,
          senderId: retried.message.senderId,
          recipientId: retried.peerId ?? '',
          content: retried.message.body,
          moderationStatus: retried.message.moderationStatus,
          moderationCategory: retried.message.moderationCategory,
          moderationSeverity: retried.message.moderationSeverity,
          moderationConfidence: retried.message.moderationConfidence,
          moderationModel: retried.message.moderationModel,
          moderationReason: retried.message.moderationReason,
          delivered: retried.message.delivered,
          linkScans: [],
          attachment: null,
          createdAt: retried.message.createdAt.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

safeConnectRouter.post(
  '/conversations/:conversationId/report',
  messagingRateLimiter,
  requireCsrf,
  validateRequest({ params: convParamsSchema, body: reportBodySchema }),
  async (req, res, next) => {
    try {
      const conversationId = paramStr(req.params.conversationId);
      const conv = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { participants: true },
      });
      if (!conv) {
        throw new NotFoundError('Conversation not found');
      }
      const isParticipant = conv.participants.some((p) => p.userId === req.user!.id);
      if (!isParticipant) {
        throw new ForbiddenError('You are not a participant of this conversation');
      }
      const peer = conv.participants.find((p) => p.userId !== req.user!.id);
      if (!peer) {
        throw new NotFoundError('Peer user not found');
      }

      await createSafetyReport(req.user!.id, {
        reportedUserId: peer.userId,
        conversationId,
        messageId: req.body.messageId,
        reason: req.body.reason,
      });

      const incident = await prisma.moderationIncident.create({
        data: {
          messageId: req.body.messageId ?? null,
          conversationId,
          reporterId: req.user!.id,
          reportedUserId: peer.userId,
          category: 'USER_REPORT',
          severity: 'MEDIUM',
          status: 'OPEN',
          evidencePreview: req.body.reason.slice(0, 180),
        },
      });

      await recordModerationAudit({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'USER_REPORT_SUBMITTED',
        targetId: incident.id,
        details: `Reported user ${peer.userId}: ${req.body.reason}`,
      });

      res.status(201).json({
        success: true,
        ok: true,
        incidentId: incident.id,
      });
    } catch (err) {
      next(err);
    }
  }
);

safeConnectRouter.post(
  '/conversations/:conversationId/block',
  requireCsrf,
  validateRequest({ params: convParamsSchema }),
  async (req, res, next) => {
    try {
      const conversationId = paramStr(req.params.conversationId);
      const conv = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { participants: true },
      });
      if (!conv) throw new NotFoundError('Conversation not found');
      if (!conv.participants.some((p) => p.userId === req.user!.id)) {
        throw new ForbiddenError('Not a participant');
      }
      const peer = conv.participants.find((p) => p.userId !== req.user!.id);
      if (!peer) throw new NotFoundError('Peer not found');

      await blockUser(req.user!.id, peer.userId, 'Blocked from SafeConnect conversation');
      await recordModerationAudit({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'USER_BLOCKED',
        targetId: peer.userId,
        details: `Blocked in conversation ${conversationId}`,
      });

      res.status(200).json({
        success: true,
        ok: true,
        connectionStatus: 'BLOCKED',
        blockedBy: req.user!.id,
      });
    } catch (err) {
      next(err);
    }
  }
);

safeConnectRouter.post(
  '/conversations/:conversationId/unblock',
  requireCsrf,
  validateRequest({ params: convParamsSchema }),
  async (req, res, next) => {
    try {
      const conversationId = paramStr(req.params.conversationId);
      const conv = await prisma.conversation.findUnique({
        where: { id: conversationId },
        include: { participants: true },
      });
      if (!conv) throw new NotFoundError('Conversation not found');
      if (!conv.participants.some((p) => p.userId === req.user!.id)) {
        throw new ForbiddenError('Not a participant');
      }
      const peer = conv.participants.find((p) => p.userId !== req.user!.id);
      if (!peer) throw new NotFoundError('Peer not found');

      const existingBlocker = await getBlockBlocker(req.user!.id, peer.userId);
      if (existingBlocker && existingBlocker !== req.user!.id) {
        throw new ForbiddenError('Only the user who initiated the block can unblock this conversation');
      }

      await unblockUser(req.user!.id, peer.userId);
      await recordModerationAudit({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'USER_UNBLOCKED',
        targetId: peer.userId,
        details: `Unblocked in conversation ${conversationId}`,
      });

      res.status(200).json({
        success: true,
        ok: true,
        connectionStatus: 'ACCEPTED',
      });
    } catch (err) {
      next(err);
    }
  }
);

safeConnectRouter.post(
  '/messages/:messageId/appeal',
  messagingRateLimiter,
  requireCsrf,
  validateRequest({ params: msgParamsSchema, body: appealBodySchema }),
  async (req, res, next) => {
    try {
      const messageId = paramStr(req.params.messageId);
      const message = await prisma.message.findUnique({
        where: { id: messageId },
        select: { id: true, senderId: true, conversationId: true, body: true },
      });
      if (!message) {
        throw new NotFoundError('Message not found');
      }
      if (message.senderId !== req.user!.id) {
        throw new ForbiddenError('Only the sender can appeal a moderated message');
      }

      let incident = await prisma.moderationIncident.findFirst({
        where: { messageId },
      });

      if (incident) {
        incident = await prisma.moderationIncident.update({
          where: { id: incident.id },
          data: {
            status: 'APPEALED',
            appealNote: req.body.appealNote,
          },
        });
      } else {
        incident = await prisma.moderationIncident.create({
          data: {
            messageId,
            conversationId: message.conversationId,
            reporterId: req.user!.id,
            reportedUserId: req.user!.id,
            category: 'HARASSMENT',
            severity: 'MEDIUM',
            status: 'APPEALED',
            evidencePreview: message.body.slice(0, 180),
            appealNote: req.body.appealNote,
          },
        });
      }

      await recordModerationAudit({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'MODERATION_APPEAL_SUBMITTED',
        targetId: incident.id,
        details: req.body.appealNote,
      });

      res.status(200).json({
        success: true,
        ok: true,
        status: incident.status,
      });
    } catch (err) {
      next(err);
    }
  }
);
