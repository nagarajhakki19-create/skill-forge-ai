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

  const decision = await moderateMessage({
    senderId: userId,
    conversationId,
    content: rawBody,
    attachment,
  });

  if (decision.outcome === 'WARNING' && !confirmWarning) {
    return {
      outcome: 'WARNING' as const,
      reason: decision.reason ?? 'Please review this message before sending.',
      linkScans: decision.linkScans,
      attachment: decision.attachment,
      profileBlocked: false,
      reportedToAdmin: false,
    };
  }

  const delivered = decision.outcome === 'SAFE' || decision.outcome === 'WARNING';
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const msg = await tx.message.create({
      data: {
        conversationId,
        senderId: userId,
        body: sanitized || `[Attachment: ${attachment?.name ?? 'file'}]`,
        moderationStatus: decision.outcome,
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
          reportedUserId: userId,
          category: decision.category,
          severity: decision.severity,
          status: 'OPEN',
          evidencePreview: sanitized.slice(0, 180),
        },
      });

      await tx.moderationAuditLog.create({
        data: {
          actorId: userId,
          actorRole: 'SYSTEM_MODERATION',
          action: `AUTO_${decision.outcome}_${decision.category}`,
          targetId: incident.id,
          details: decision.reason ?? 'Automated SafeConnect moderation trigger',
        },
      });
    }

    if (decision.autoBlockProfile) {
      await tx.userBlock.upsert({
        where: {
          blockerId_blockedId: { blockerId: peer.userId, blockedId: userId },
        },
        update: { reason: decision.reason ?? 'Auto-blocked by SafeConnect policy' },
        create: {
          blockerId: peer.userId,
          blockedId: userId,
          reason: decision.reason ?? 'Auto-blocked by SafeConnect policy',
        },
      });

      await tx.userRestriction.create({
        data: {
          userId,
          restrictedById: userId,
          restrictionType: 'MESSAGING_SUSPENDED',
          reason: decision.reason ?? 'Automated threat/abuse protection',
          active: true,
        },
      });
    }

    return msg;
  });

  if (decision.autoBlockProfile) {
    await recordModerationAudit({
      actorId: userId,
      actorRole: 'SYSTEM_MODERATION',
      action: 'AUTO_BLOCK_PROFILE',
      targetId: userId,
      details: `Auto-blocked messaging between ${userId} and ${peer.userId} due to ${decision.category}`,
    });
  }

  return {
    outcome: decision.outcome,
    reason: decision.reason ?? undefined,
    profileBlocked: decision.autoBlockProfile,
    reportedToAdmin: decision.reportToAdmin,
    linkScans: decision.linkScans,
    attachment: decision.attachment,
    peerId: peer.userId,
    message: result,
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
