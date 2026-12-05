/*
 * The one database client for the whole API. Services import `prisma` from here to read and write
 * tables. Prisma 7 talks to PostgreSQL through the node-postgres driver adapter (same as document-routing).
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { env } from '../config/env';

// In development, `tsx watch` reloads files on every save. Keeping the client on globalThis stops each
// reload from opening a new set of database connections.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient(): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
    log: ['warn', 'error'],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
