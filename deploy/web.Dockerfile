# Web image: builds the React app, then serves it with Caddy, which also does HTTPS and forwards /api
# to the API. Modeled on document-routing's. Build from the project root:
#   docker build -f deploy/web.Dockerfile -t leave-web .
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci --ignore-scripts
COPY packages packages
COPY apps/web apps/web
# The Google client id is public; it is built into the page.
ARG VITE_GOOGLE_CLIENT_ID=""
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
RUN npm run build -w @leave/web

FROM caddy:2-alpine
COPY --from=build /app/apps/web/dist /srv
# The default Caddyfile is the local-network one; docker-compose.prod.yml mounts the chosen one over it.
COPY deploy/Caddyfile.local /etc/caddy/Caddyfile
