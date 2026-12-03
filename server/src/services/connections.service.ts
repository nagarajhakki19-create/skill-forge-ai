import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { getBlockedUserIds, isBlockedBetween } from './safety.service.js';

const userSafeSelect = {
  id: true,
  name: true,
  profile: {
    select: {
      college: true,
      department: true,
      bio: true,
      profileVisibility: true,
    },
  },
  userSkills: {
    where: { skillType: 'KNOWN' },
    select: {
      proficiencyLevel: true,
      skill: { select: { id: true, name: true } },
    },
  },
} as const;

export async function sendConnectionRequest(
  requesterId: string,
  receiverId: string,
  message?: string
) {
  if (requesterId === receiverId) {
    throw new BadRequestError('You cannot connect with yourself');
  }

  const blocked = await isBlockedBetween(requesterId, receiverId);
  if (blocked) {
    throw new ForbiddenError('Cannot send a connection request to a blocked user');
  }

  const receiver = await prisma.user.findUnique({
    where: { id: receiverId },
    select: {
      id: true,
      profile: { select: { profileVisibility: true } },
    },
  });
  if (!receiver) {
    throw new NotFoundError('Student not found');
  }
  if (receiver.profile?.profileVisibility === 'PRIVATE') {
    throw new ForbiddenError('This student profile is private and not accepting requests');
  }

  const existing = await prisma.connection.findFirst({
    where: {
      status: { in: ['PENDING', 'ACCEPTED'] },
      OR: [
        { requesterId, receiverId },
        { requesterId: receiverId, receiverId: requesterId },
      ],
    },
    select: { id: true, status: true },
  });

  if (existing) {
    throw new ConflictError(
      existing.status === 'ACCEPTED'
        ? 'You are already connected with this student'
        : 'A pending connection request already exists between you'
    );
  }

  return prisma.connection.create({
    data: {
      requesterId,
      receiverId,
      message: message?.trim() || null,
      status: 'PENDING',
    },
    include: {
      requester: { select: userSafeSelect },
      receiver: { select: userSafeSelect },
    },
  });
}

export async function listAcceptedConnections(userId: string) {
  const blockedIds = await getBlockedUserIds(userId);

  const rows = await prisma.connection.findMany({
    where: {
      status: 'ACCEPTED',
      OR: [{ requesterId: userId }, { receiverId: userId }],
    },
    include: {
      requester: { select: userSafeSelect },
      receiver: { select: userSafeSelect },
    },
    orderBy: { respondedAt: 'desc' },
  });

  return rows
    .map((row) => {
      const peer = row.requesterId === userId ? row.receiver : row.requester;
      return {
        connectionId: row.id,
        connectedAt: row.respondedAt ?? row.updatedAt,
        user: {
          id: peer.id,
          name: peer.name,
          college: peer.profile?.college ?? '',
          department: peer.profile?.department ?? '',
          bio: peer.profile?.bio ?? null,
          knownSkills: peer.userSkills.map((us) => ({
            id: us.skill.id,
            name: us.skill.name,
            proficiencyLevel: us.proficiencyLevel,
          })),
        },
      };
    })
    .filter((item) => !blockedIds.has(item.user.id));
}

export async function listConnectionRequests(userId: string) {
  const blockedIds = await getBlockedUserIds(userId);

  const [receivedRows, sentRows] = await Promise.all([
    prisma.connection.findMany({
      where: { receiverId: userId, status: 'PENDING' },
      include: { requester: { select: userSafeSelect } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.connection.findMany({
      where: { requesterId: userId, status: 'PENDING' },
      include: { receiver: { select: userSafeSelect } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  return {
    received: receivedRows
      .filter((r) => !blockedIds.has(r.requesterId))
      .map((r) => ({
        id: r.id,
        message: r.message,
        status: r.status,
        createdAt: r.createdAt,
        user: {
          id: r.requester.id,
          name: r.requester.name,
          college: r.requester.profile?.college ?? '',
          department: r.requester.profile?.department ?? '',
          knownSkills: r.requester.userSkills.map((us) => us.skill.name),
        },
      })),
    sent: sentRows
      .filter((s) => !blockedIds.has(s.receiverId))
      .map((s) => ({
        id: s.id,
        message: s.message,
        status: s.status,
        createdAt: s.createdAt,
        user: {
          id: s.receiver.id,
          name: s.receiver.name,
          college: s.receiver.profile?.college ?? '',
          department: s.receiver.profile?.department ?? '',
          knownSkills: s.receiver.userSkills.map((us) => us.skill.name),
        },
      })),
  };
}

export async function respondToConnectionRequest(
  userId: string,
  connectionId: string,
  decision: 'ACCEPTED' | 'DECLINED'
) {
  const existing = await prisma.connection.findUnique({ where: { id: connectionId } });
  if (!existing) {
    throw new NotFoundError('Connection request not found');
  }
  if (existing.receiverId !== userId) {
    throw new ForbiddenError('Only the recipient can respond to this connection request');
  }
  if (existing.status !== 'PENDING') {
    throw new BadRequestError(`Request has already been ${existing.status}`);
  }

  return prisma.connection.update({
    where: { id: connectionId },
    data: {
      status: decision,
      respondedAt: new Date(),
    },
  });
}

export async function cancelOrRemoveConnection(userId: string, connectionId: string) {
  const existing = await prisma.connection.findUnique({ where: { id: connectionId } });
  if (!existing) {
    throw new NotFoundError('Connection not found');
  }
  if (existing.requesterId !== userId && existing.receiverId !== userId) {
    throw new ForbiddenError('You are not part of this connection');
  }

  if (existing.status === 'PENDING') {
    if (existing.requesterId !== userId) {
      throw new ForbiddenError('Only the sender can cancel a pending request');
    }
    return prisma.connection.update({
      where: { id: connectionId },
      data: { status: 'CANCELLED', respondedAt: new Date() },
    });
  }

  if (existing.status === 'ACCEPTED') {
    await prisma.connection.delete({ where: { id: connectionId } });
    return { removed: true };
  }

  throw new BadRequestError('Connection cannot be modified in its current state');
}
