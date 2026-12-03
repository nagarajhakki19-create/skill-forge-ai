import { PrismaClient } from '@prisma/client';
import { env } from '../config/env.js';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error'],
  });

if (!env.isProduction) {
  globalForPrisma.prisma = prisma;
}

export class DatabaseConnectionError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message);
    this.name = 'DatabaseConnectionError';
    if (cause !== undefined) {
      this.cause = cause;
    }
  }
}

/**
 * Establishes and verifies the SQLite connection via Prisma.
 */
export async function connectDatabase(client: PrismaClient = prisma): Promise<void> {
  try {
    await client.$connect();
    await client.$queryRaw`SELECT 1`;
  } catch (err) {
    throw new DatabaseConnectionError(
      'Failed to connect to SQLite database via Prisma',
      err
    );
  }
}

/**
 * Checks whether the database responds to a lightweight query.
 */
export async function checkDatabaseHealth(client: PrismaClient = prisma): Promise<boolean> {
  try {
    await client.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

/**
 * Cleanly disconnects the Prisma client.
 */
export async function disconnectDatabase(client: PrismaClient = prisma): Promise<void> {
  try {
    await client.$disconnect();
  } catch (err) {
    console.error('[Database] Error during disconnect:', err);
  }
}
