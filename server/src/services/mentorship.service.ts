import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { getBlockedUserIds, isBlockedBetween } from './safety.service.js';

function parseStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

const mentorshipInclude = {
  mentee: {
    select: {
      id: true,
      name: true,
      profile: { select: { college: true, department: true } },
    },
  },
  mentor: {
    select: {
      id: true,
      name: true,
      profile: { select: { college: true, department: true } },
    },
  },
  goals: {
    orderBy: { createdAt: 'asc' as const },
  },
} as const;

export async function listAvailableMentors(userId: string) {
  const blockedIds = await getBlockedUserIds(userId);
  blockedIds.add(userId);

  const mentors = await prisma.user.findMany({
    where: {
      id: { notIn: Array.from(blockedIds) },
      role: 'STUDENT',
      profile: { is: { profileVisibility: 'PUBLIC' } },
      matchPreference: { is: { openToMentoring: true, isDiscoverable: true } },
    },
    select: {
      id: true,
      name: true,
      profile: {
        select: { college: true, department: true, bio: true, interests: true },
      },
      matchPreference: {
        select: { mentoringTopics: true, preferredCategories: true },
      },
      userSkills: {
        where: { skillType: 'KNOWN' },
        select: {
          proficiencyLevel: true,
          skill: { select: { id: true, name: true, category: true } },
        },
      },
      portfolioProjects: {
        select: { id: true, title: true },
      },
    },
  });

  return mentors.map((m) => ({
    id: m.id,
    name: m.name,
    college: m.profile?.college ?? '',
    department: m.profile?.department ?? '',
    bio: m.profile?.bio ?? null,
    mentoringTopics: parseStringArray(m.matchPreference?.mentoringTopics),
    preferredCategories: parseStringArray(m.matchPreference?.preferredCategories),
    knownSkills: m.userSkills.map((us) => ({
      id: us.skill.id,
      name: us.skill.name,
      category: us.skill.category,
      proficiencyLevel: us.proficiencyLevel,
    })),
    projectsCount: m.portfolioProjects.length,
  }));
}

export async function createMentorshipRequest(
  menteeId: string,
  input: {
    mentorId: string;
    topic: string;
    learningSummary: string;
    preferredMethod?: 'ONLINE_CALL' | 'ASYNC_REVIEW' | 'IN_PERSON';
    availability?: string;
    initialGoalTitle?: string;
  }
) {
  if (menteeId === input.mentorId) {
    throw new BadRequestError('You cannot request mentorship from yourself');
  }

  const blocked = await isBlockedBetween(menteeId, input.mentorId);
  if (blocked) {
    throw new ForbiddenError('Cannot request mentorship with a blocked user');
  }

  const mentor = await prisma.user.findUnique({
    where: { id: input.mentorId },
    include: {
      matchPreference: { select: { openToMentoring: true } },
    },
  });

  if (!mentor) {
    throw new NotFoundError('Mentor not found');
  }

  // Never auto-assign someone as a mentor based on score alone: mentor must opt in
  if (!mentor.matchPreference?.openToMentoring) {
    throw new BadRequestError('This student has not opted in as a mentor');
  }

  const existing = await prisma.mentorship.findFirst({
    where: {
      menteeId,
      mentorId: input.mentorId,
      status: { in: ['PENDING', 'ACCEPTED', 'ACTIVE'] },
    },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError('An active or pending mentorship already exists with this mentor');
  }

  return prisma.mentorship.create({
    data: {
      menteeId,
      mentorId: input.mentorId,
      topic: input.topic.trim(),
      learningSummary: input.learningSummary.trim(),
      preferredMethod: input.preferredMethod ?? 'ONLINE_CALL',
      availability: input.availability?.trim() || null,
      status: 'PENDING',
      ...(input.initialGoalTitle?.trim()
        ? {
            goals: {
              create: {
                authorId: menteeId,
                title: input.initialGoalTitle.trim(),
                description: input.learningSummary.trim(),
                status: 'PENDING',
              },
            },
          }
        : {}),
    },
    include: mentorshipInclude,
  });
}

export async function listMentorshipsForUser(userId: string) {
  const rows = await prisma.mentorship.findMany({
    where: {
      OR: [{ menteeId: userId }, { mentorId: userId }],
    },
    include: mentorshipInclude,
    orderBy: { createdAt: 'desc' },
  });

  return rows.map((row) => ({
    ...row,
    myRole: row.mentorId === userId ? 'MENTOR' : 'MENTEE',
  }));
}

export async function updateMentorshipStatus(
  userId: string,
  mentorshipId: string,
  input: {
    status: 'ACCEPTED' | 'DECLINED' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';
    mentorFeedback?: string;
    availability?: string;
  }
) {
  const existing = await prisma.mentorship.findUnique({ where: { id: mentorshipId } });
  if (!existing) {
    throw new NotFoundError('Mentorship not found');
  }

  const isMentor = existing.mentorId === userId;
  const isMentee = existing.menteeId === userId;
  if (!isMentor && !isMentee) {
    throw new ForbiddenError('You are not a participant in this mentorship');
  }

  if (input.mentorFeedback !== undefined && !isMentor) {
    throw new ForbiddenError('Only the mentor can provide mentor progress feedback');
  }

  if (input.status === 'ACCEPTED' || input.status === 'DECLINED') {
    if (!isMentor) {
      throw new ForbiddenError('Only the mentor can accept or decline a mentorship request');
    }
    if (existing.status !== 'PENDING') {
      throw new BadRequestError(`Cannot transition from ${existing.status} to ${input.status}`);
    }
  } else if (input.status === 'ACTIVE') {
    if (!isMentor) {
      throw new ForbiddenError('Only the mentor can activate mentorship');
    }
    if (!['PENDING', 'ACCEPTED', 'ACTIVE'].includes(existing.status)) {
      throw new BadRequestError(`Cannot activate mentorship in status ${existing.status}`);
    }
  } else if (input.status === 'COMPLETED') {
    if (!['ACCEPTED', 'ACTIVE'].includes(existing.status)) {
      throw new BadRequestError('Only accepted or active mentorships can be completed');
    }
  } else if (input.status === 'CANCELLED') {
    if (existing.status === 'PENDING' && !isMentee) {
      throw new ForbiddenError('Only the mentee can cancel a pending request');
    }
    if (['COMPLETED', 'DECLINED', 'CANCELLED'].includes(existing.status)) {
      throw new BadRequestError(`Mentorship is already ${existing.status}`);
    }
  }

  return prisma.mentorship.update({
    where: { id: mentorshipId },
    data: {
      status: input.status,
      mentorFeedback: input.mentorFeedback?.trim() ?? existing.mentorFeedback,
      availability: input.availability?.trim() ?? existing.availability,
      respondedAt:
        input.status === 'ACCEPTED' || input.status === 'DECLINED'
          ? new Date()
          : existing.respondedAt,
      completedAt: input.status === 'COMPLETED' ? new Date() : existing.completedAt,
    },
    include: mentorshipInclude,
  });
}

async function assertMentorshipParticipant(userId: string, mentorshipId: string) {
  const mentorship = await prisma.mentorship.findUnique({ where: { id: mentorshipId } });
  if (!mentorship) {
    throw new NotFoundError('Mentorship not found');
  }
  if (mentorship.menteeId !== userId && mentorship.mentorId !== userId) {
    throw new ForbiddenError('You are not a participant in this mentorship');
  }
  return mentorship;
}

export async function addMentorshipGoal(
  userId: string,
  mentorshipId: string,
  input: { title: string; description?: string; progressNote?: string }
) {
  const mentorship = await assertMentorshipParticipant(userId, mentorshipId);
  if (['DECLINED', 'CANCELLED'].includes(mentorship.status)) {
    throw new BadRequestError('Cannot add goals to a declined or cancelled mentorship');
  }

  return prisma.mentorshipGoal.create({
    data: {
      mentorshipId,
      authorId: userId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      progressNote: input.progressNote?.trim() || null,
      status: 'PENDING',
    },
  });
}

export async function listMentorshipGoals(userId: string, mentorshipId: string) {
  await assertMentorshipParticipant(userId, mentorshipId);
  return prisma.mentorshipGoal.findMany({
    where: { mentorshipId },
    orderBy: { createdAt: 'asc' },
  });
}

export async function updateMentorshipGoal(
  userId: string,
  mentorshipId: string,
  goalId: string,
  input: { status?: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'; progressNote?: string }
) {
  await assertMentorshipParticipant(userId, mentorshipId);
  const existing = await prisma.mentorshipGoal.findFirst({
    where: { id: goalId, mentorshipId },
  });
  if (!existing) {
    throw new NotFoundError('Mentorship goal not found');
  }

  return prisma.mentorshipGoal.update({
    where: { id: goalId },
    data: {
      status: input.status,
      progressNote:
        input.progressNote === undefined ? undefined : input.progressNote.trim() || null,
    },
  });
}
