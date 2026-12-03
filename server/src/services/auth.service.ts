import type { Role } from '@prisma/client';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
} from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import {
  generateCsrfToken,
  generateSessionToken,
  hashPassword,
  hashSessionToken,
  sanitizeUser,
  verifyPassword,
} from '../lib/security.js';

export interface RegisterStudentInput {
  name: string;
  email: string;
  password: string;
  college: string;
  department: string;
  bio?: string;
  interests?: string[];
  knownSkills?: string[];
  learningGoals?: string[];
}

export interface LoginInput {
  email: string;
  password: string;
  portal?: 'student' | 'admin';
  rememberMe?: boolean;
}

export interface SessionMeta {
  ipAddress?: string;
  userAgent?: string;
}

const SESSION_STANDARD_MS = 24 * 60 * 60 * 1000; // 1 day
const SESSION_REMEMBER_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export async function registerStudent(input: RegisterStudentInput, meta: SessionMeta = {}) {
  const normalizedEmail = input.email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await hashPassword(input.password);
  const rawSessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawSessionToken);
  const csrfToken = generateCsrfToken();
  const maxAgeMs = SESSION_REMEMBER_MS;
  const expiresAt = new Date(Date.now() + maxAgeMs);

  const createdUser = await prisma.$transaction(async (tx) => {
    // Public registration strictly assigns STUDENT regardless of any other context.
    const user = await tx.user.create({
      data: {
        name: input.name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: 'STUDENT',
        profile: {
          create: {
            college: input.college.trim(),
            department: input.department.trim(),
            bio: input.bio?.trim() || null,
            interests: JSON.stringify(input.interests ?? []),
            profileVisibility: 'PUBLIC',
          },
        },
      },
      include: {
        profile: true,
      },
    });

    const attachSkills = async (names: string[] | undefined, skillType: 'KNOWN' | 'LEARNING') => {
      if (!names || names.length === 0) return;
      for (const rawName of names) {
        const cleanName = rawName.trim();
        if (!cleanName) continue;
        const skill = await tx.skill.upsert({
          where: { name: cleanName },
          update: {},
          create: { name: cleanName, category: 'General' },
        });
        await tx.userSkill.upsert({
          where: { userId_skillId: { userId: user.id, skillId: skill.id } },
          update: {},
          create: {
            userId: user.id,
            skillId: skill.id,
            proficiencyLevel: skillType === 'KNOWN' ? 'INTERMEDIATE' : 'BEGINNER',
            skillType,
          },
        });
      }
    };

    await attachSkills(input.knownSkills, 'KNOWN');
    await attachSkills(input.learningGoals, 'LEARNING');

    await tx.session.create({
      data: {
        tokenHash,
        csrfToken,
        userId: user.id,
        ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        userAgent: meta.userAgent?.slice(0, 255) ?? null,
        expiresAt,
      },
    });

    return user;
  });

  return {
    user: sanitizeUser(createdUser),
    csrfToken,
    sessionToken: rawSessionToken,
    maxAgeMs,
  };
}

export async function loginUser(input: LoginInput, meta: SessionMeta = {}) {
  const normalizedEmail = input.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      profile: true,
    },
  });

  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const passwordValid = await verifyPassword(input.password, user.passwordHash);
  if (!passwordValid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (input.portal === 'admin' && user.role !== 'ADMIN') {
    throw new ForbiddenError('Administrator credentials are required for this portal');
  }

  const rawSessionToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawSessionToken);
  const csrfToken = generateCsrfToken();
  const maxAgeMs = input.rememberMe ? SESSION_REMEMBER_MS : SESSION_STANDARD_MS;
  const expiresAt = new Date(Date.now() + maxAgeMs);

  await prisma.session.create({
    data: {
      tokenHash,
      csrfToken,
      userId: user.id,
      ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
      userAgent: meta.userAgent?.slice(0, 255) ?? null,
      expiresAt,
    },
  });

  return {
    user: sanitizeUser(user),
    csrfToken,
    sessionToken: rawSessionToken,
    maxAgeMs,
  };
}

export async function logoutSession(sessionId: string): Promise<void> {
  await prisma.session.update({
    where: { id: sessionId },
    data: { revokedAt: new Date() },
  });
}

export async function getAuthenticatedUser(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      profile: true,
      userSkills: {
        include: { skill: true },
      },
    },
  });

  if (!user) {
    throw new UnauthorizedError('User not found');
  }

  return {
    ...sanitizeUser(user),
    skills: user.userSkills.map((us) => ({
      id: us.skill.id,
      name: us.skill.name,
      category: us.skill.category,
      proficiencyLevel: us.proficiencyLevel,
      skillType: us.skillType,
    })),
  };
}

export async function updateUserRoleByAdmin(
  targetUserId: string,
  newRole: Role,
  actorUserId: string
) {
  if (targetUserId === actorUserId && newRole !== 'ADMIN') {
    throw new ForbiddenError('Administrators cannot demote their own active account');
  }

  const existing = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true },
  });

  if (!existing) {
    throw new NotFoundError('Target user not found');
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: { role: newRole },
    include: { profile: true },
  });

  return sanitizeUser(updated);
}
