import crypto from 'node:crypto';
import type { Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';

export const SESSION_COOKIE_NAME = 'sf_session';
export const CSRF_COOKIE_NAME = 'sf_csrf';

export async function hashPassword(plainText: string): Promise<string> {
  const rounds = env.isProduction ? 12 : 10;
  return bcrypt.hash(plainText, rounds);
}

export async function verifyPassword(plainText: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plainText, hash);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SafeProfileData {
  id: string;
  college: string;
  department: string;
  bio: string | null;
  interests: string[];
  profileVisibility: string;
}

export interface UserRecordForSanitize {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
  passwordHash?: unknown;
  profile?: {
    id: string;
    college: string;
    department: string;
    bio: string | null;
    interests: string;
    profileVisibility: string;
  } | null;
}

export function sanitizeUser(user: UserRecordForSanitize) {
  let parsedInterests: string[] = [];
  if (user.profile?.interests) {
    try {
      const parsed = JSON.parse(user.profile.interests);
      if (Array.isArray(parsed)) {
        parsedInterests = parsed.filter((item): item is string => typeof item === 'string');
      }
    } catch {
      parsedInterests = [];
    }
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    profile: user.profile
      ? {
          id: user.profile.id,
          college: user.profile.college,
          department: user.profile.department,
          bio: user.profile.bio,
          interests: parsedInterests,
          profileVisibility: user.profile.profileVisibility,
        }
      : null,
  };
}
