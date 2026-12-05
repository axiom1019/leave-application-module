/*
 * Runs once before the database tests: creates the leave_test database if it is missing and applies
 * every migration to it, so the tests always run against the real, current schema.
 */
import { execSync } from 'node:child_process';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { REPO_ROOT, TEST_DATABASE_NAME, testDatabaseUrls } from './testDatabase';

export default async function setup(): Promise<void> {
  const { serverUrl, testUrl } = testDatabaseUrls();
  const server = new PrismaClient({ adapter: new PrismaPg({ connectionString: serverUrl }) });
  try {
    const found = await server.$queryRaw<
      unknown[]
    >`SELECT 1 FROM pg_database WHERE datname = ${TEST_DATABASE_NAME}`;
    if (found.length === 0) {
      await server.$executeRawUnsafe(`CREATE DATABASE ${TEST_DATABASE_NAME}`);
    }
  } finally {
    await server.$disconnect();
  }
  execSync('npx prisma migrate deploy', {
    cwd: REPO_ROOT,
    env: { ...process.env, DATABASE_URL: testUrl },
    stdio: 'pipe',
  });
}
