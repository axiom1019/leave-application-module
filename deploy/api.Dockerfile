# API image, modeled on document-routing's. Build from the project root:
#   docker build -f deploy/api.Dockerfile -t leave-api .
# It holds Chromium so the API can turn the printed form into a PDF (PDF_CHROMIUM_PATH below).
FROM node:22-bookworm-slim

# OpenSSL for Prisma; Chromium and fonts for the PDF of the form (Liberation fonts match Arial's sizes).
RUN apt-get update && apt-get install -y --no-install-recommends \
    openssl ca-certificates chromium fonts-liberation fonts-dejavu-core \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production \
    PDF_CHROMIUM_PATH=/usr/bin/chromium \
    STORAGE_DIR=/app/storage

COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
# tsx and prisma are devDependencies but the API runs on them, so install everything.
RUN npm ci --include=dev --ignore-scripts

# prisma.config.ts tells the Prisma 7 CLI where the schema and migrations are.
COPY prisma.config.ts ./
COPY prisma prisma
COPY packages packages
COPY apps/api apps/api
# Files keep the permissions they had on the build computer; make sure the API's user can read them.
RUN chmod -R a+rX package.json package-lock.json tsconfig.base.json prisma.config.ts prisma packages apps && npx prisma generate

RUN mkdir -p /app/storage && chown -R node:node /app/storage
USER node
EXPOSE 5100

# Apply any pending database migrations, then start the API.
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start -w @leave/api"]
