import { BadRequestError, ForbiddenError, NotFoundError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

export async function isBlockedBetween(userA: string, userB: string): Promise<boolean> {
  const [block, interactionBlock] = await Promise.all([
    prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
      select: { id: true },
    }),
    prisma.matchInteraction.findFirst({
      where: {
        status: 'BLOCKED',
        OR: [
          { userId: userA, targetUserId: userB },
          { userId: userB, targetUserId: userA },
        ],
      },
      select: { id: true },
    }),
  ]);

  return Boolean(block || interactionBlock);
}

export async function getBlockBlocker(userA: string, userB: string): Promise<string | null> {
  const [block, interactionBlock] = await Promise.all([
    prisma.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userA, blockedId: userB },
          { blockerId: userB, blockedId: userA },
        ],
      },
      select: { blockerId: true },
    }),
    prisma.matchInteraction.findFirst({
      where: {
        status: 'BLOCKED',
        OR: [
          { userId: userA, targetUserId: userB },
          { userId: userB, targetUserId: userA },
        ],
      },
      select: { userId: true },
    }),
  ]);

  return block?.blockerId ?? interactionBlock?.userId ?? null;
}

export async function getBlockDetailsForUser(userId: string): Promise<Map<string, string>> {
  const [blocks, interactionBlocks] = await Promise.all([
    prisma.userBlock.findMany({
      where: {
        OR: [{ blockerId: userId }, { blockedId: userId }],
      },
      select: { blockerId: true, blockedId: true },
    }),
    prisma.matchInteraction.findMany({
      where: {
        status: 'BLOCKED',
        OR: [{ userId }, { targetUserId: userId }],
      },
      select: { userId: true, targetUserId: true },
    }),
  ]);

  const map = new Map<string, string>();
  for (const m of interactionBlocks) {
    const peerId = m.userId === userId ? m.targetUserId : m.userId;
    map.set(peerId, m.userId);
  }
  for (const b of blocks) {
    const peerId = b.blockerId === userId ? b.blockedId : b.blockerId;
    map.set(peerId, b.blockerId);
  }
  return map;
}

export async function getBlockedUserIds(userId: string): Promise<Set<string>> {
  const details = await getBlockDetailsForUser(userId);
  return new Set(details.keys());
}

export async function blockUser(blockerId: string, blockedId: string, reason?: string) {
  if (blockerId === blockedId) {
    throw new BadRequestError('You cannot block yourself');
  }

  const target = await prisma.user.findUnique({
    where: { id: blockedId },
    select: { id: true },
  });
  if (!target) {
    throw new NotFoundError('User not found');
  }

  const block = await prisma.$transaction(async (tx) => {
    const upserted = await tx.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      update: { reason: reason?.trim() || null },
      create: {
        blockerId,
        blockedId,
        reason: reason?.trim() || null,
      },
    });

    await tx.matchInteraction.upsert({
      where: { userId_targetUserId: { userId: blockerId, targetUserId: blockedId } },
      update: { status: 'BLOCKED', notes: reason?.trim() || null },
      create: {
        userId: blockerId,
        targetUserId: blockedId,
        status: 'BLOCKED',
        matchCategory: 'ALL',
        notes: reason?.trim() || null,
      },
    });

    return upserted;
  });

  return block;
}

export async function unblockUser(blockerId: string, blockedId: string) {
  await prisma.$transaction(async (tx) => {
    await tx.userBlock.deleteMany({
      where: { blockerId, blockedId },
    });
    await tx.matchInteraction.deleteMany({
      where: { userId: blockerId, targetUserId: blockedId, status: 'BLOCKED' },
    });
  });
}

export async function listMyBlockedUsers(blockerId: string) {
  const blocks = await prisma.userBlock.findMany({
    where: { blockerId },
    include: {
      blocked: {
        select: {
          id: true,
          name: true,
          profile: {
            select: {
              college: true,
              department: true,
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return blocks.map((b) => ({
    id: b.id,
    blockedUserId: b.blockedId,
    name: b.blocked.name,
    college: b.blocked.profile?.college ?? '',
    department: b.blocked.profile?.department ?? '',
    reason: b.reason,
    createdAt: b.createdAt,
  }));
}

export async function createSafetyReport(
  reporterId: string,
  input: {
    reportedUserId?: string;
    conversationId?: string;
    messageId?: string;
    reason: string;
    details?: string;
  }
) {
  if (!input.reportedUserId && !input.conversationId && !input.messageId) {
    throw new BadRequestError('Must specify a user, conversation, or message to report');
  }

  let resolvedReportedUserId = input.reportedUserId ?? null;
  let resolvedConversationId = input.conversationId ?? null;

  if (input.messageId) {
    const msg = await prisma.message.findUnique({
      where: { id: input.messageId },
      include: {
        conversation: {
          include: { participants: { select: { userId: true } } },
        },
      },
    });
    if (!msg) {
      throw new NotFoundError('Reported message not found');
    }
    const isParticipant = msg.conversation.participants.some((p) => p.userId === reporterId);
    if (!isParticipant) {
      throw new ForbiddenError('You can only report messages in conversations you belong to');
    }
    resolvedConversationId = msg.conversationId;
    if (!resolvedReportedUserId && msg.senderId !== reporterId) {
      resolvedReportedUserId = msg.senderId;
    }
  } else if (input.conversationId) {
    const part = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId: input.conversationId,
          userId: reporterId,
        },
      },
    });
    if (!part) {
      throw new ForbiddenError('You can only report conversations you participate in');
    }
  }

  if (resolvedReportedUserId) {
    if (resolvedReportedUserId === reporterId) {
      throw new BadRequestError('You cannot report yourself');
    }
    const exists = await prisma.user.findUnique({
      where: { id: resolvedReportedUserId },
      select: { id: true },
    });
    if (!exists) {
      throw new NotFoundError('Reported user not found');
    }
  }

  return prisma.messageReport.create({
    data: {
      reporterId,
      reportedUserId: resolvedReportedUserId,
      conversationId: resolvedConversationId,
      messageId: input.messageId ?? null,
      reason: input.reason.trim(),
      details: input.details?.trim() || null,
      status: 'OPEN',
    },
  });
}

export async function listMyReports(reporterId: string) {
  return prisma.messageReport.findMany({
    where: { reporterId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      reportedUserId: true,
      conversationId: true,
      messageId: true,
      reason: true,
      details: true,
      status: true,
      createdAt: true,
    },
  });
}
