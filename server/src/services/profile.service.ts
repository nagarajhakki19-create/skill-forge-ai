import type { Role } from '@prisma/client';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { isBlockedBetween } from './safety.service.js';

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

function formatProject(p: {
  id: string;
  userId: string;
  title: string;
  description: string;
  technologies: string;
  projectUrl: string | null;
  repositoryUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: p.id,
    userId: p.userId,
    title: p.title,
    description: p.description,
    technologies: parseStringArray(p.technologies),
    projectUrl: p.projectUrl,
    repositoryUrl: p.repositoryUrl,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function formatUserSkill(us: {
  id: string;
  userId: string;
  skillId: string;
  proficiencyLevel: string;
  skillType: string;
  createdAt: Date;
  updatedAt: Date;
  skill: { id: string; name: string; category: string; description: string | null };
}) {
  return {
    id: us.id,
    skillId: us.skillId,
    name: us.skill.name,
    category: us.skill.category,
    description: us.skill.description,
    proficiencyLevel: us.proficiencyLevel,
    skillType: us.skillType,
    createdAt: us.createdAt,
    updatedAt: us.updatedAt,
  };
}

function formatLearningGoal(lg: {
  id: string;
  userId: string;
  skillId: string;
  targetLevel: string;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
  skill: { id: string; name: string; category: string; description: string | null };
}) {
  return {
    id: lg.id,
    skillId: lg.skillId,
    skillName: lg.skill.name,
    category: lg.skill.category,
    targetLevel: lg.targetLevel,
    description: lg.description,
    createdAt: lg.createdAt,
    updatedAt: lg.updatedAt,
  };
}

export async function getMyFullProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      updatedAt: true,
      profile: true,
      userSkills: {
        include: { skill: true },
        orderBy: { createdAt: 'desc' },
      },
      learningGoals: {
        include: { skill: true },
        orderBy: { createdAt: 'desc' },
      },
      portfolioProjects: {
        orderBy: { createdAt: 'desc' },
      },
      achievements: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!user) {
    throw new NotFoundError('User profile not found');
  }

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    },
    profile: user.profile
      ? {
          id: user.profile.id,
          userId: user.profile.userId,
          college: user.profile.college,
          department: user.profile.department,
          bio: user.profile.bio,
          interests: parseStringArray(user.profile.interests),
          profileVisibility: user.profile.profileVisibility,
          createdAt: user.profile.createdAt,
          updatedAt: user.profile.updatedAt,
        }
      : null,
    skills: user.userSkills.map(formatUserSkill),
    learningGoals: user.learningGoals.map(formatLearningGoal),
    projects: user.portfolioProjects.map(formatProject),
    achievements: user.achievements,
  };
}

export interface UpdateProfileInput {
  name?: string;
  college: string;
  department: string;
  bio?: string | null;
  interests?: string[];
  profileVisibility?: 'PUBLIC' | 'CONNECTIONS_ONLY' | 'PRIVATE';
}

export async function updateMyProfile(userId: string, input: UpdateProfileInput) {
  await prisma.$transaction(async (tx) => {
    if (input.name) {
      await tx.user.update({
        where: { id: userId },
        data: { name: input.name.trim() },
      });
    }

    await tx.profile.upsert({
      where: { userId },
      update: {
        college: input.college.trim(),
        department: input.department.trim(),
        bio: input.bio === undefined ? undefined : input.bio?.trim() || null,
        interests: input.interests ? JSON.stringify(input.interests) : undefined,
        profileVisibility: input.profileVisibility,
      },
      create: {
        userId,
        college: input.college.trim(),
        department: input.department.trim(),
        bio: input.bio?.trim() || null,
        interests: JSON.stringify(input.interests ?? []),
        profileVisibility: input.profileVisibility ?? 'PUBLIC',
      },
    });
  });

  return getMyFullProfile(userId);
}

export async function getScopedUserProfile(
  targetUserId: string,
  viewer?: { id: string; role: Role }
) {
  const user = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: {
      id: true,
      name: true,
      role: true,
      createdAt: true,
      profile: true,
      userSkills: {
        include: { skill: true },
        orderBy: { createdAt: 'desc' },
      },
      learningGoals: {
        include: { skill: true },
        orderBy: { createdAt: 'desc' },
      },
      portfolioProjects: {
        orderBy: { createdAt: 'desc' },
      },
      achievements: {
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!user || !user.profile) {
    throw new NotFoundError('Student profile not found');
  }

  const isOwner = viewer?.id === targetUserId;
  const isAdmin = viewer?.role === 'ADMIN';

  if (viewer?.id && !isOwner && !isAdmin) {
    const blocked = await isBlockedBetween(viewer.id, targetUserId);
    if (blocked) {
      throw new ForbiddenError('This student profile is unavailable');
    }
  }

  const visibility = user.profile.profileVisibility;

  if (visibility === 'PRIVATE' && !isOwner && !isAdmin) {
    throw new ForbiddenError('This student profile is private');
  }

  if (visibility === 'CONNECTIONS_ONLY' && !isOwner && !isAdmin) {
    if (!viewer?.id) {
      throw new ForbiddenError('This profile is restricted to accepted connections');
    }
    const accepted = await prisma.connection.findFirst({
      where: {
        status: 'ACCEPTED',
        OR: [
          { requesterId: viewer.id, receiverId: targetUserId },
          { requesterId: targetUserId, receiverId: viewer.id },
        ],
      },
      select: { id: true },
    });
    if (!accepted) {
      throw new ForbiddenError('This profile is restricted to accepted connections');
    }
  }

  // Never expose private account fields such as email or passwordHash
  return {
    user: {
      id: user.id,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt,
    },
    profile: {
      id: user.profile.id,
      userId: user.profile.userId,
      college: user.profile.college,
      department: user.profile.department,
      bio: user.profile.bio,
      interests: parseStringArray(user.profile.interests),
      profileVisibility: user.profile.profileVisibility,
    },
    skills: user.userSkills.map(formatUserSkill),
    learningGoals: user.learningGoals.map(formatLearningGoal),
    projects: user.portfolioProjects.map(formatProject),
    achievements: user.achievements,
  };
}

// ============================================================================
// SKILL ASSIGNMENTS
// ============================================================================

export async function listMySkills(userId: string) {
  const rows = await prisma.userSkill.findMany({
    where: { userId },
    include: { skill: true },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(formatUserSkill);
}

export async function addSkillToMyProfile(
  userId: string,
  input: {
    skillId: string;
    proficiencyLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
    skillType: 'KNOWN' | 'LEARNING';
  }
) {
  const skill = await prisma.skill.findUnique({
    where: { id: input.skillId },
    select: { id: true },
  });
  if (!skill) {
    throw new NotFoundError('Selected skill does not exist in catalogue');
  }

  const existing = await prisma.userSkill.findUnique({
    where: { userId_skillId: { userId, skillId: input.skillId } },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError('This skill is already assigned to your profile');
  }

  const created = await prisma.userSkill.create({
    data: {
      userId,
      skillId: input.skillId,
      proficiencyLevel: input.proficiencyLevel,
      skillType: input.skillType,
    },
    include: { skill: true },
  });

  return formatUserSkill(created);
}

export async function updateMySkill(
  userId: string,
  userSkillId: string,
  input: {
    proficiencyLevel?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
    skillType?: 'KNOWN' | 'LEARNING';
  }
) {
  const existing = await prisma.userSkill.findUnique({
    where: { id: userSkillId },
  });
  if (!existing) {
    throw new NotFoundError('Skill assignment not found');
  }
  if (existing.userId !== userId) {
    throw new ForbiddenError('You can only modify your own skill assignments');
  }

  const updated = await prisma.userSkill.update({
    where: { id: userSkillId },
    data: {
      proficiencyLevel: input.proficiencyLevel,
      skillType: input.skillType,
    },
    include: { skill: true },
  });

  return formatUserSkill(updated);
}

export async function removeMySkill(userId: string, userSkillId: string) {
  const existing = await prisma.userSkill.findUnique({
    where: { id: userSkillId },
  });
  if (!existing) {
    throw new NotFoundError('Skill assignment not found');
  }
  if (existing.userId !== userId) {
    throw new ForbiddenError('You can only remove your own skill assignments');
  }

  await prisma.userSkill.delete({ where: { id: userSkillId } });
}

// ============================================================================
// LEARNING GOALS
// ============================================================================

export async function listMyLearningGoals(userId: string) {
  const rows = await prisma.learningGoal.findMany({
    where: { userId },
    include: { skill: true },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(formatLearningGoal);
}

export async function addLearningGoal(
  userId: string,
  input: {
    skillId: string;
    targetLevel: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
    description?: string;
  }
) {
  const skill = await prisma.skill.findUnique({
    where: { id: input.skillId },
    select: { id: true },
  });
  if (!skill) {
    throw new NotFoundError('Selected skill does not exist in catalogue');
  }

  const existing = await prisma.learningGoal.findUnique({
    where: { userId_skillId: { userId, skillId: input.skillId } },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError('A learning goal for this skill already exists');
  }

  const created = await prisma.learningGoal.create({
    data: {
      userId,
      skillId: input.skillId,
      targetLevel: input.targetLevel,
      description: input.description?.trim() || null,
    },
    include: { skill: true },
  });

  return formatLearningGoal(created);
}

export async function updateLearningGoal(
  userId: string,
  goalId: string,
  input: {
    targetLevel?: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';
    description?: string | null;
  }
) {
  const existing = await prisma.learningGoal.findUnique({ where: { id: goalId } });
  if (!existing) {
    throw new NotFoundError('Learning goal not found');
  }
  if (existing.userId !== userId) {
    throw new ForbiddenError('You can only modify your own learning goals');
  }

  const updated = await prisma.learningGoal.update({
    where: { id: goalId },
    data: {
      targetLevel: input.targetLevel,
      description: input.description === undefined ? undefined : input.description?.trim() || null,
    },
    include: { skill: true },
  });

  return formatLearningGoal(updated);
}

export async function removeLearningGoal(userId: string, goalId: string) {
  const existing = await prisma.learningGoal.findUnique({ where: { id: goalId } });
  if (!existing) {
    throw new NotFoundError('Learning goal not found');
  }
  if (existing.userId !== userId) {
    throw new ForbiddenError('You can only delete your own learning goals');
  }

  await prisma.learningGoal.delete({ where: { id: goalId } });
}

// ============================================================================
// PORTFOLIO PROJECTS
// ============================================================================

export async function listMyProjects(userId: string) {
  const rows = await prisma.portfolioProject.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
  return rows.map(formatProject);
}

export async function createPortfolioProject(
  userId: string,
  input: {
    title: string;
    description: string;
    technologies: string[];
    projectUrl?: string | null;
    repositoryUrl?: string | null;
  }
) {
  const created = await prisma.portfolioProject.create({
    data: {
      userId,
      title: input.title.trim(),
      description: input.description.trim(),
      technologies: JSON.stringify(input.technologies),
      projectUrl: input.projectUrl?.trim() || null,
      repositoryUrl: input.repositoryUrl?.trim() || null,
    },
  });
  return formatProject(created);
}

export async function updatePortfolioProject(
  userId: string,
  projectId: string,
  input: {
    title?: string;
    description?: string;
    technologies?: string[];
    projectUrl?: string | null;
    repositoryUrl?: string | null;
  }
) {
  const existing = await prisma.portfolioProject.findUnique({ where: { id: projectId } });
  if (!existing) {
    throw new NotFoundError('Portfolio project not found');
  }
  if (existing.userId !== userId) {
    throw new ForbiddenError('You can only edit your own portfolio projects');
  }

  const updated = await prisma.portfolioProject.update({
    where: { id: projectId },
    data: {
      title: input.title?.trim(),
      description: input.description?.trim(),
      technologies: input.technologies ? JSON.stringify(input.technologies) : undefined,
      projectUrl: input.projectUrl === undefined ? undefined : input.projectUrl?.trim() || null,
      repositoryUrl:
        input.repositoryUrl === undefined ? undefined : input.repositoryUrl?.trim() || null,
    },
  });
  return formatProject(updated);
}

export async function deletePortfolioProject(userId: string, projectId: string) {
  const existing = await prisma.portfolioProject.findUnique({ where: { id: projectId } });
  if (!existing) {
    throw new NotFoundError('Portfolio project not found');
  }
  if (existing.userId !== userId) {
    throw new ForbiddenError('You can only delete your own portfolio projects');
  }

  await prisma.portfolioProject.delete({ where: { id: projectId } });
}

// ============================================================================
// ACHIEVEMENTS
// ============================================================================

export async function listMyAchievements(userId: string) {
  return prisma.achievement.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createAchievement(
  userId: string,
  input: {
    title: string;
    description: string;
    achievementType: 'HACKATHON' | 'CERTIFICATION' | 'COMPETITION' | 'PUBLICATION' | 'MILESTONE';
    evidenceUrl?: string | null;
  }
) {
  // Never auto-label student-submitted achievements or certificates as INSTITUTION_VERIFIED
  return prisma.achievement.create({
    data: {
      userId,
      title: input.title.trim(),
      description: input.description.trim(),
      achievementType: input.achievementType,
      evidenceUrl: input.evidenceUrl?.trim() || null,
      verificationStatus: 'SELF_REPORTED',
    },
  });
}

export async function updateAchievement(
  userId: string,
  achievementId: string,
  input: {
    title?: string;
    description?: string;
    achievementType?: 'HACKATHON' | 'CERTIFICATION' | 'COMPETITION' | 'PUBLICATION' | 'MILESTONE';
    evidenceUrl?: string | null;
  }
) {
  const existing = await prisma.achievement.findUnique({ where: { id: achievementId } });
  if (!existing) {
    throw new NotFoundError('Achievement not found');
  }
  if (existing.userId !== userId) {
    throw new ForbiddenError('You can only edit your own achievements');
  }

  return prisma.achievement.update({
    where: { id: achievementId },
    data: {
      title: input.title?.trim(),
      description: input.description?.trim(),
      achievementType: input.achievementType,
      evidenceUrl: input.evidenceUrl === undefined ? undefined : input.evidenceUrl?.trim() || null,
    },
  });
}

export async function deleteAchievement(userId: string, achievementId: string) {
  const existing = await prisma.achievement.findUnique({ where: { id: achievementId } });
  if (!existing) {
    throw new NotFoundError('Achievement not found');
  }
  if (existing.userId !== userId) {
    throw new ForbiddenError('You can only delete your own achievements');
  }

  await prisma.achievement.delete({ where: { id: achievementId } });
}
