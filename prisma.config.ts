// Prisma 7 settings (same setup as document-routing).
// Prisma no longer reads .env by itself, so load it here. In Docker the variables come from the
// container environment and there is no .env file, which is fine.
import { config } from 'dotenv';
import { defineConfig } from 'prisma/config';

config({ quiet: true });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Read directly (not env()) so `prisma generate` works in a Docker build, where no database URL is set.
    url: process.env.DATABASE_URL ?? '',
  },
});
