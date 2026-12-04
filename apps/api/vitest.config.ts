// Test settings for the API. Fake, non-secret values so tests never depend on your real .env.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@localhost:5434/test?schema=public',
      FRONTEND_URL: 'http://localhost:5174',
      APP_URL: 'http://localhost:5174',
    },
  },
});
