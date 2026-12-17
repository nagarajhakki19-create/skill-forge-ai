import { BadRequestError, ForbiddenError, NotFoundError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  type AttachmentScanInput,
  moderateMessage,
  recordModerationAudit,
} from './safeConnect.service.js';
import { getBlockBlocker, getBlockDetailsForUser, isBlockedBetween } from './safety.service.js';

function sanitizeMessageText(raw: string): string {
  // Strip ASCII control chars except newline/tab, and neutralize HTML angle brackets
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .trim();
}

async function resolveMessagingAuthorization(
  userA: string,
  userB: string
): Promise<{
  relationshipType: 'CONNECTION' | 'MENTORSHIP' | 'SKILL_EXCHANGE';
  connectionId?: string;
  mentorshipId?: string;
}> {
  const blocked = await isBlockedBetween(userA, userB);
  if (blocked) {
    throw new ForbiddenError('Messaging is disabled because a user block is active');
  }

  const acceptedConn = await prisma.connection.findFirst({
    where: {
      status: 'ACCEPTED',
      OR: [
        { requesterId: userA, receiverId: userB },
        { requesterId: userB, receiverId: userA },
      ],
    },
    select: { id: true },
  });
  if (acceptedConn) {
    return { relationshipType: 'CONNECTION', connectionId: acceptedConn.id };
  }

  const approvedMentorship = await prisma.mentorship.findFirst({
    where: {
      status: { in: ['ACCEPTED', 'ACTIVE'] },
      OR: [
        { menteeId: userA, mentorId: userB },
        { menteeId: userB, mentorId: userA },
      ],
    },
    select: { id: true },
  });
  if (approvedMentorship) {
    return { relationshipType: 'MENTORSHIP', mentorshipId: approvedMentorship.id };
  }

  const acceptedExchange = await prisma.skillExchange.findFirst({
    where: {
      status: 'ACCEPTED',
      OR: [
        { requesterId: userA, recipientId: userB },
        { requesterId: userB, recipientId: userA },
      ],
    },
    select: { id: true },
  });
  if (acceptedExchange) {
    return { relationshipType: 'SKILL_EXCHANGE' };
  }

  throw new ForbiddenError(
    'Private messaging is only available for accepted connections or approved mentorships'
  );
}

export async function createOrGetConversation(userId: string, recipientId: string) {
  if (userId === recipientId) {
    throw new BadRequestError('Cannot start a conversation with yourself');
  }

  const recipient = await prisma.user.findUnique({
    where: { id: recipientId },
    select: { id: true },
  });
  if (!recipient) {
    throw new NotFoundError('Recipient user not found');
  }

  const authRel = await resolveMessagingAuthorization(userId, recipientId);

  const existing = await prisma.conversation.findFirst({
    where: {
      AND: [
        { participants: { some: { userId } } },
        { participants: { some: { userId: recipientId } } },
      ],
    },
    include: {
      participants: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              profile: { select: { college: true, department: true } },
            },
          },
        },
      },
    },
  });

  if (existing) {
    return existing;
  }

  return prisma.conversation.create({
    data: {
      relationshipType: authRel.relationshipType,
      connectionId: authRel.connectionId ?? null,
      mentorshipId: authRel.mentorshipId ?? null,
      participants: {
        create: [
          { userId, lastReadAt: new Date() },
          { userId: recipientId },
        ],
      },
    },
    include: {
      participants: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              profile: { select: { college: true, department: true } },
            },
          },
        },
      },
    },
  });
}

export async function listConversations(userId: string) {
  const blockDetails = await getBlockDetailsForUser(userId);

  const participations = await prisma.conversationParticipant.findMany({
    where: { userId },
    include: {
      conversation: {
        include: {
          participants: {
            include: {
              user: {
                select: {
                  id: true,
                  name: true,
                  profile: { select: { college: true, department: true } },
                },
              },
            },
          },
          messages: {
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              senderId: true,
              body: true,
              createdAt: true,
            },
          },
        },
      },
    },
    orderBy: {
      conversation: {
        lastMessageAt: 'desc',
      },
    },
  });

  const results = [];
  for (const part of participations) {
    const conv = part.conversation;
    const peerPart = conv.participants.find((p) => p.userId !== userId);
    const peer = peerPart?.user;

    const unreadCount = await prisma.message.count({
      where: {
        conversationId: conv.id,
        senderId: { not: userId },
        ...(part.lastReadAt ? { createdAt: { gt: part.lastReadAt } } : {}),
      },
    });

    const blockedBy = peer ? (blockDetails.get(peer.id) ?? null) : null;

    results.push({
      id: conv.id,
      relationshipType: conv.relationshipType,
      lastMessageAt: conv.lastMessageAt ?? conv.createdAt,
      unreadCount,
      isBlocked: blockedBy !== null,
      blockedBy,
      peer: peer
        ? {
            id: peer.id,
            name: peer.name,
            college: peer.profile?.college ?? '',
            department: peer.profile?.department ?? '',
          }
        : null,
      lastMessage: conv.messages[0] ?? null,
    });
  }

  return results;
}

async function assertConversationParticipant(userId: string, conversationId: string) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      participants: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              profile: { select: { college: true, department: true } },
            },
          },
        },
      },
    },
  });

  if (!conversation) {
    throw new NotFoundError('Conversation not found');
  }

  const isParticipant = conversation.participants.some((p) => p.userId === userId);
  if (!isParticipant) {
    throw new ForbiddenError('You do not have access to this private conversation');
  }

  return conversation;
}

export async function getConversationMessages(
  userId: string,
  conversationId: string,
  limit = 100
) {
  const conversation = await assertConversationParticipant(userId, conversationId);
  const peer = conversation.participants.find((p) => p.userId !== userId)?.user;
  const blockedBy = peer ? await getBlockBlocker(userId, peer.id) : null;
  const blocked = blockedBy !== null;

  const messages = await prisma.message.findMany({
    where: {
      conversationId,
      OR: [{ delivered: true }, { senderId: userId }],
    },
    orderBy: { createdAt: 'asc' },
    take: limit,
    select: {
      id: true,
      conversationId: true,
      senderId: true,
      body: true,
      moderationStatus: true,
      moderationCategory: true,
      moderationSeverity: true,
      moderationConfidence: true,
      moderationModel: true,
      moderationReason: true,
      delivered: true,
      linkScansJson: true,
      attachmentJson: true,
      createdAt: true,
      sender: {
        select: { id: true, name: true },
      },
      incidents: {
        select: { status: true },
        orderBy: { updatedAt: 'desc' },
        take: 1,
      },
    },
  });

  return {
    conversation: {
      id: conversation.id,
      relationshipType: conversation.relationshipType,
      isBlocked: blocked,
      blockedBy,
      peer: peer
        ? {
            id: peer.id,
            name: peer.name,
            college: peer.profile?.college ?? '',
            department: peer.profile?.department ?? '',
          }
        : null,
    },
    messages,
  };
}

export async function sendSafeConnectMessage(params: {
  userId: string;
  conversationId: string;
  rawBody: string;
  attachment?: AttachmentScanInput | null;
  confirmWarning?: boolean;
  clientNonce?: string;
}) {
  const { userId, conversationId, rawBody, attachment, confirmWarning, clientNonce } = params;
  const conversation = await assertConversationParticipant(userId, conversationId);
  const peer = conversation.participants.find((p) => p.userId !== userId);
  if (!peer) {
    throw new BadRequestError('Conversation has no recipient');
  }

  // Re-verify relationship & block status on every send
  await resolveMessagingAuthorization(userId, peer.userId);

  // Enforce active moderation restrictions (MESSAGING_SUSPENDED / ACCOUNT_RESTRICTED)
  const activeRestriction = await prisma.userRestriction.findFirst({
    where: {
      userId,
      active: true,
      restrictionType: { in: ['MESSAGING_SUSPENDED', 'ACCOUNT_RESTRICTED'] },
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    select: { id: true, reason: true },
  });
  if (activeRestriction) {
    throw new ForbiddenError(
      `Your messaging privileges are currently restricted: ${activeRestriction.reason}`
    );
  }

  const sanitized = sanitizeMessageText(rawBody);
  if (sanitized.length === 0 && !attachment) {
    throw new BadRequestError('Message cannot be empty');
  }

  const recentContextRows = await prisma.message.findMany({
    where: { conversationId, delivered: true },
    orderBy: { createdAt: 'desc' },
    take: 3,
    select: { body: true },
  });
  const contextMessages = recentContextRows.reverse().map((r) => r.body);

  const decision = await moderateMessage({
    senderId: userId,
    conversationId,
    content: rawBody,
    attachment,
    contextMessages,
  });

  if (decision.outcome === 'WARNING' && !confirmWarning) {
    return {
      outcome: 'WARNING' as const,
      category: decision.mlLabel,
      severity: decision.severity,
      confidence: decision.confidence,
      serviceUnavailable: false,
      reason: decision.reason ?? 'Please review this message before sending.',
      linkScans: decision.linkScans,
      attachment: decision.attachment,
      profileBlocked: false,
      reportedToAdmin: false,
      temporaryRestrictionApplied: false,
    };
  }

  const delivered = decision.outcome === 'SAFE' || decision.outcome === 'WARNING';
  const now = new Date();
  const restrictionExpiresAt =
    decision.temporaryRestrictionHours && decision.temporaryRestrictionHours > 0
      ? new Date(now.getTime() + decision.temporaryRestrictionHours * 3600 * 1000)
      : null;

  const result = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        conversationId,
        senderId: userId,
        body: sanitized || `[Attachment: ${attachment?.name ?? 'file'}]`,
        moderationStatus: decision.outcome,
        moderationCategory: decision.mlLabel,
        moderationSeverity: decision.severity,
        moderationConfidence: decision.confidence,
        moderationModel: decision.modelId,
        moderationReason: decision.reason,
        delivered,
        linkScansJson: JSON.stringify(decision.linkScans),
        attachmentJson: decision.attachment ? JSON.stringify(decision.attachment) : null,
        clientNonce: clientNonce ?? null,
      },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        body: true,
        moderationStatus: true,
        moderationCategory: true,
        moderationSeverity: true,
        moderationConfidence: true,
        moderationModel: true,
        moderationReason: true,
        delivered: true,
        linkScansJson: true,
        attachmentJson: true,
        createdAt: true,
        sender: { select: { id: true, name: true } },
      },
    });

    if (delivered) {
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: now },
      });
      await tx.conversationParticipant.update({
        where: {
          conversationId_userId: { conversationId, userId },
        },
        data: { lastReadAt: now },
      });
    }

    if (decision.reportToAdmin) {
      const incident = await tx.moderationIncident.create({
        data: {
          messageId: msg.id,
          conversationId,
          reporterId: null,
          recipientId: peer.userId,
          reportedUserId: userId,
          category: decision.category,
          mlCategory: decision.mlLabel,
          severity: decision.severity,
          detectionConfidence: decision.confidence,
          urgent: decision.urgent,
          status: 'OPEN',
          evidencePreview: sanitized.slice(0, 180),
        },
      });

      await tx.moderationAuditLog.create({
        data: {
          actorId: userId,
          actorRole: 'SYSTEM_MODERATION',
          action: decision.urgent
            ? `URGENT_${decision.outcome}_${decision.mlLabel}`
            : `AUTO_${decision.outcome}_${decision.mlLabel}`,
          targetId: incident.id,
          details: `${decision.reason ?? 'Automated SafeConnect moderation trigger'} (confidence=${decision.confidence ?? 'n/a'})`,
        },
      });
    }

    if (decision.autoBlockProfile) {
      await tx.userBlock.upsert({
        where: {
          blockerId_blockedId: { blockerId: peer.userId, blockedId: userId },
        },
        update: { reason: decision.reason ?? 'Auto-blocked by SafeConnect safety policy' },
        create: {
          blockerId: peer.userId,
          blockedId: userId,
          reason: decision.reason ?? 'Auto-blocked by SafeConnect safety policy',
        },
      });
    }

    if (restrictionExpiresAt) {
      await tx.userRestriction.create({
        data: {
          userId,
          restrictedById: userId,
          restrictionType: 'MESSAGING_SUSPENDED',
          reason: decision.reason ?? 'Temporary messaging restriction pending human review',
          active: true,
          expiresAt: restrictionExpiresAt,
        },
      });
    }

    return msg;
  });

  if (decision.autoBlockProfile || restrictionExpiresAt) {
    await recordModerationAudit({
      actorId: userId,
      actorRole: 'SYSTEM_MODERATION',
      action: restrictionExpiresAt ? 'TEMP_MESSAGING_RESTRICTION' : 'AUTO_BLOCK_THREAD',
      targetId: userId,
      details: `Applied safeguard for ${userId} in conversation ${conversationId} (${decision.mlLabel}, expires=${restrictionExpiresAt?.toISOString() ?? 'thread-only'})`,
    });
  }

  return {
    outcome: decision.outcome,
    category: decision.mlLabel,
    severity: decision.severity,
    confidence: decision.confidence,
    serviceUnavailable: decision.serviceUnavailable,
    urgent: decision.urgent,
    temporaryRestrictionApplied: Boolean(restrictionExpiresAt),
    reason: decision.reason ?? undefined,
    profileBlocked: decision.autoBlockProfile,
    reportedToAdmin: decision.reportToAdmin,
    linkScans: decision.linkScans,
    attachment: decision.attachment,
    peerId: peer.userId,
    message: result,
  };
}

export async function retryPendingModerationMessage(userId: string, messageId: string) {
  const existing = await prisma.message.findUnique({
    where: { id: messageId },
    include: {
      conversation: {
        include: { participants: true },
      },
      sender: { select: { id: true, name: true } },
    },
  });

  if (!existing) {
    throw new NotFoundError('Message not found');
  }
  if (existing.senderId !== userId) {
    throw new ForbiddenError('Only the sender can retry moderation for this message');
  }
  if (existing.delivered) {
    throw new BadRequestError('This message has already been delivered');
  }
  if (existing.moderationCategory !== 'MODERATION_UNAVAILABLE') {
    throw new BadRequestError('Only messages held due to moderation unavailability can be retried automatically');
  }

  const peer = existing.conversation.participants.find((p) => p.userId !== userId);
  if (!peer) {
    throw new BadRequestError('Conversation peer not found');
  }

  const decision = await moderateMessage({
    senderId: userId,
    conversationId: existing.conversationId,
    content: existing.body,
  });

  if (decision.serviceUnavailable) {
    return {
      outcome: 'PENDING_REVIEW' as const,
      serviceUnavailable: true,
      reason: decision.reason,
      message: existing,
    };
  }

  const delivered = decision.outcome === 'SAFE';
  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.update({
      where: { id: existing.id },
      data: {
        moderationStatus: decision.outcome,
        moderationCategory: decision.mlLabel,
        moderationSeverity: decision.severity,
        moderationConfidence: decision.confidence,
        moderationModel: decision.modelId,
        moderationReason: decision.reason,
        delivered,
      },
      select: {
        id: true,
        conversationId: true,
        senderId: true,
        body: true,
        moderationStatus: true,
        moderationCategory: true,
        moderationSeverity: true,
        moderationConfidence: true,
        moderationModel: true,
        moderationReason: true,
        delivered: true,
        linkScansJson: true,
        attachmentJson: true,
        createdAt: true,
        sender: { select: { id: true, name: true } },
      },
    });

    if (delivered) {
      await tx.conversation.update({
        where: { id: existing.conversationId },
        data: { lastMessageAt: now },
      });
    } else if (decision.reportToAdmin) {
      await tx.moderationIncident.create({
        data: {
          messageId: msg.id,
          conversationId: existing.conversationId,
          recipientId: peer.userId,
          reportedUserId: userId,
          category: decision.category,
          mlCategory: decision.mlLabel,
          severity: decision.severity,
          detectionConfidence: decision.confidence,
          urgent: decision.urgent,
          status: 'OPEN',
          evidencePreview: existing.body.slice(0, 180),
        },
      });
    }

    return msg;
  });

  return {
    outcome: decision.outcome,
    category: decision.mlLabel,
    severity: decision.severity,
    confidence: decision.confidence,
    serviceUnavailable: false,
    reason: decision.reason ?? undefined,
    peerId: peer.userId,
    message: updated,
  };
}

export async function sendMessageToConversation(
  userId: string,
  conversationId: string,
  rawBody: string
) {
  const res = await sendSafeConnectMessage({
    userId,
    conversationId,
    rawBody,
    confirmWarning: true,
  });

  if (res.outcome === 'BLOCKED' || res.outcome === 'PENDING_REVIEW') {
    throw new ForbiddenError(res.reason || 'Message blocked by SafeConnect moderation');
  }

  return res.message!;
}

export async function markConversationRead(userId: string, conversationId: string) {
  await assertConversationParticipant(userId, conversationId);
  await prisma.conversationParticipant.update({
    where: {
      conversationId_userId: { conversationId, userId },
    },
    data: { lastReadAt: new Date() },
  });
}
