// Database tests (*.dbtest.ts): run against a real PostgreSQL database called leave_test, so row locks,
// unique keys and the audit log trigger behave exactly as in production. Needs `npm run db:up` first.
import { defineConfig } from 'vitest/config';
import { testDatabaseUrls } from './src/testing/testDatabase';

export default defineConfig({
  test: {
    include: ['src/**/*.dbtest.ts'],
    globalSetup: ['./src/testing/dbGlobalSetup.ts'],
    setupFiles: ['./src/testing/dbSetup.ts'],
    // The files share one database, so they run one after another.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: testDatabaseUrls().testUrl,
      FRONTEND_URL: 'http://localhost:5174',
      APP_URL: 'http://localhost:5174',
      MAIL_PROVIDER: 'log',
      GOVMAIL_DOMAIN: 'dhsud.gov.ph',
      LOG_LEVEL: 'silent',
    },
  },
});
