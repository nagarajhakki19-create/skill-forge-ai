import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { getBlockedUserIds, isBlockedBetween } from './safety.service.js';

export type ExchangeStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'COMPLETED';

const exchangeInclude = {
  requester: {
    select: {
      id: true,
      name: true,
      profile: { select: { college: true, department: true } },
    },
  },
  recipient: {
    select: {
      id: true,
      name: true,
      profile: { select: { college: true, department: true } },
    },
  },
  offeredSkill: { select: { id: true, name: true, category: true } },
  requestedSkill: { select: { id: true, name: true, category: true } },
} as const;

export async function createSkillExchange(
  requesterId: string,
  input: {
    recipientId: string;
    offeredSkillId: string;
    requestedSkillId: string;
    sessionFormat?: 'ONLINE' | 'IN_PERSON' | 'ASYNC';
    message?: string;
  }
) {
  if (requesterId === input.recipientId) {
    throw new BadRequestError('Cannot send a skill exchange request to yourself');
  }

  if (input.offeredSkillId === input.requestedSkillId) {
    throw new BadRequestError('Offered skill and requested skill must be different');
  }

  const blocked = await isBlockedBetween(requesterId, input.recipientId);
  if (blocked) {
    throw new ForbiddenError('Cannot create a skill exchange with a blocked user');
  }

  const [recipient, offeredSkill, requestedSkill] = await Promise.all([
    prisma.user.findUnique({
      where: { id: input.recipientId },
      select: { id: true, profile: { select: { profileVisibility: true } } },
    }),
    prisma.skill.findUnique({ where: { id: input.offeredSkillId }, select: { id: true } }),
    prisma.skill.findUnique({ where: { id: input.requestedSkillId }, select: { id: true } }),
  ]);

  if (!recipient) {
    throw new NotFoundError('Recipient student not found');
  }
  if (!offeredSkill || !requestedSkill) {
    throw new NotFoundError('Selected skill not found');
  }

  const existingActive = await prisma.skillExchange.findFirst({
    where: {
      status: { in: ['PENDING', 'ACCEPTED'] },
      OR: [
        {
          requesterId,
          recipientId: input.recipientId,
          offeredSkillId: input.offeredSkillId,
          requestedSkillId: input.requestedSkillId,
        },
        {
          requesterId: input.recipientId,
          recipientId: requesterId,
          offeredSkillId: input.requestedSkillId,
          requestedSkillId: input.offeredSkillId,
        },
      ],
    },
    select: { id: true },
  });

  if (existingActive) {
    throw new ConflictError('An active skill exchange request already exists for this pair');
  }

  const created = await prisma.skillExchange.create({
    data: {
      requesterId,
      recipientId: input.recipientId,
      offeredSkillId: input.offeredSkillId,
      requestedSkillId: input.requestedSkillId,
      sessionFormat: input.sessionFormat ?? 'ONLINE',
      message: input.message?.trim() || null,
      status: 'PENDING',
    },
    include: exchangeInclude,
  });

  return created;
}

export async function listSkillExchanges(userId: string) {
  const rows = await prisma.skillExchange.findMany({
    where: {
      OR: [{ requesterId: userId }, { recipientId: userId }],
    },
    include: exchangeInclude,
    orderBy: { createdAt: 'desc' },
  });

  return rows.map((row) => ({
    ...row,
    direction: row.requesterId === userId ? 'SENT' : 'RECEIVED',
  }));
}

export async function listExchangeOpportunities(userId: string) {
  const blockedIds = await getBlockedUserIds(userId);
  blockedIds.add(userId);

  const [mySkills, myGoals, candidates] = await Promise.all([
    prisma.userSkill.findMany({
      where: { userId },
      include: { skill: true },
    }),
    prisma.learningGoal.findMany({
      where: { userId },
      include: { skill: true },
    }),
    prisma.user.findMany({
      where: {
        id: { notIn: Array.from(blockedIds) },
        role: 'STUDENT',
        profile: { is: { profileVisibility: 'PUBLIC' } },
      },
      select: {
        id: true,
        name: true,
        profile: { select: { college: true, department: true } },
        userSkills: {
          include: { skill: { select: { id: true, name: true, category: true } } },
        },
        learningGoals: {
          include: { skill: { select: { id: true, name: true, category: true } } },
        },
      },
    }),
  ]);

  const myKnown = mySkills.filter((s) => s.skillType === 'KNOWN');
  const myKnownIds = new Set(myKnown.map((s) => s.skillId));
  const myWantedIds = new Set([
    ...mySkills.filter((s) => s.skillType === 'LEARNING').map((s) => s.skillId),
    ...myGoals.map((g) => g.skillId),
  ]);

  const offers: Array<{
    userId: string;
    name: string;
    college: string;
    department: string;
    offeredSkill: { id: string; name: string; category: string; proficiencyLevel: string };
    wantedSkills: Array<{ id: string; name: string }>;
    isReciprocal: boolean;
    reciprocalMatch: { myOfferedSkillId: string; myOfferedSkillName: string } | null;
  }> = [];

  for (const c of candidates) {
    const cKnown = c.userSkills.filter((s) => s.skillType === 'KNOWN');
    const cWanted = [
      ...c.userSkills.filter((s) => s.skillType === 'LEARNING').map((s) => s.skill),
      ...c.learningGoals.map((g) => g.skill),
    ];
    const uniqueWanted = Array.from(new Map(cWanted.map((s) => [s.id, s])).values());

    const teachableToMe = cKnown.filter((k) => myWantedIds.has(k.skillId));
    const iCanTeachThem = uniqueWanted.find((w) => myKnownIds.has(w.id)) ?? null;

    for (const k of teachableToMe.length > 0 ? teachableToMe : cKnown.slice(0, 1)) {
      offers.push({
        userId: c.id,
        name: c.name,
        college: c.profile?.college ?? '',
        department: c.profile?.department ?? '',
        offeredSkill: {
          id: k.skill.id,
          name: k.skill.name,
          category: k.skill.category,
          proficiencyLevel: k.proficiencyLevel,
        },
        wantedSkills: uniqueWanted.map((s) => ({ id: s.id, name: s.name })),
        isReciprocal: Boolean(myWantedIds.has(k.skillId) && iCanTeachThem),
        reciprocalMatch:
          myWantedIds.has(k.skillId) && iCanTeachThem
            ? { myOfferedSkillId: iCanTeachThem.id, myOfferedSkillName: iCanTeachThem.name }
            : null,
      });
    }
  }

  offers.sort((a, b) => Number(b.isReciprocal) - Number(a.isReciprocal));

  return {
    myKnownSkills: myKnown.map((s) => ({
      id: s.skill.id,
      name: s.skill.name,
      category: s.skill.category,
      proficiencyLevel: s.proficiencyLevel,
    })),
    myWantedSkills: Array.from(
      new Map(
        [
          ...mySkills.filter((s) => s.skillType === 'LEARNING').map((s) => s.skill),
          ...myGoals.map((g) => g.skill),
        ].map((s) => [s.id, { id: s.id, name: s.name, category: s.category }])
      ).values()
    ),
    opportunities: offers,
  };
}

export async function getSkillExchangeById(userId: string, exchangeId: string) {
  const row = await prisma.skillExchange.findUnique({
    where: { id: exchangeId },
    include: exchangeInclude,
  });
  if (!row) {
    throw new NotFoundError('Skill exchange not found');
  }
  if (row.requesterId !== userId && row.recipientId !== userId) {
    throw new ForbiddenError('You do not have access to this skill exchange');
  }
  return row;
}

export async function updateSkillExchangeStatus(
  userId: string,
  exchangeId: string,
  nextStatus: 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED'
) {
  const existing = await prisma.skillExchange.findUnique({ where: { id: exchangeId } });
  if (!existing) {
    throw new NotFoundError('Skill exchange not found');
  }
  if (existing.requesterId !== userId && existing.recipientId !== userId) {
    throw new ForbiddenError('You do not have permission to update this exchange');
  }

  if (nextStatus === 'ACCEPTED' || nextStatus === 'DECLINED') {
    if (existing.recipientId !== userId) {
      throw new ForbiddenError('Only the recipient can accept or decline an exchange request');
    }
    if (existing.status !== 'PENDING') {
      throw new BadRequestError(`Cannot ${nextStatus.toLowerCase()} a ${existing.status} request`);
    }
  } else if (nextStatus === 'CANCELLED') {
    if (existing.requesterId !== userId) {
      throw new ForbiddenError('Only the requester can cancel a pending exchange request');
    }
    if (existing.status !== 'PENDING') {
      throw new BadRequestError('Only pending requests can be cancelled');
    }
  } else if (nextStatus === 'COMPLETED') {
    if (existing.status !== 'ACCEPTED') {
      throw new BadRequestError('Only accepted exchanges can be marked completed');
    }
  }

  return prisma.skillExchange.update({
    where: { id: exchangeId },
    data: {
      status: nextStatus,
      respondedAt:
        nextStatus === 'ACCEPTED' || nextStatus === 'DECLINED'
          ? new Date()
          : existing.respondedAt,
      completedAt: nextStatus === 'COMPLETED' ? new Date() : existing.completedAt,
    },
    include: exchangeInclude,
  });
}

export async function deleteSkillExchange(userId: string, exchangeId: string) {
  const existing = await prisma.skillExchange.findUnique({ where: { id: exchangeId } });
  if (!existing) {
    throw new NotFoundError('Skill exchange not found');
  }
  if (existing.requesterId !== userId) {
    throw new ForbiddenError('Only the requester can delete this exchange request');
  }
  if (existing.status !== 'PENDING' && existing.status !== 'CANCELLED') {
    throw new BadRequestError('Only pending or cancelled requests can be deleted');
  }

  await prisma.skillExchange.delete({ where: { id: exchangeId } });
}
