/*
 * Where the database tests run: a separate database called leave_test in the same PostgreSQL container
 * as development, so tests can empty it freely without touching your development data. The address is
 * the DATABASE_URL in .env with the database name swapped (or TEST_DATABASE_URL, if set).
 */
import path from 'node:path';
import { config } from 'dotenv';

export const TEST_DATABASE_NAME = 'leave_test';
export const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');

export function testDatabaseUrls(): { serverUrl: string; testUrl: string } {
  // Read .env without changing process.env.
  const fromFile = config({ path: path.join(REPO_ROOT, '.env'), quiet: true, processEnv: {} }).parsed ?? {};
  const serverUrl = process.env.TEST_DATABASE_URL ?? fromFile.DATABASE_URL ?? process.env.DATABASE_URL;
  if (serverUrl === undefined || serverUrl === '') {
    throw new Error('Database tests need DATABASE_URL in .env (start the database with npm run db:up).');
  }
  const url = new URL(serverUrl);
  url.pathname = `/${TEST_DATABASE_NAME}`;
  return { serverUrl, testUrl: url.toString() };
}
