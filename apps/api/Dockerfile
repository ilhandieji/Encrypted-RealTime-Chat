# syntax=docker/dockerfile:1
# Production image for the Relay NestJS API.
# Build from the REPOSITORY ROOT (the pnpm workspace + lockfile live there):
#   docker build -f apps/api/Dockerfile -t relay-api .

ARG NODE_VERSION=24.18.0

# ---------- base: Node + pnpm (version pinned by root package.json "packageManager") ----------
FROM node:${NODE_VERSION}-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /repo

# ---------- build: install all deps, generate Prisma Client, compile TypeScript ----------
FROM base AS build
COPY . .
# Only the API and its dependencies. (No BuildKit cache mount: Railway requires
# service-specific cache ids, so a plain RUN keeps the file portable.)
RUN pnpm install --frozen-lockfile --filter "@relay/api..."
RUN pnpm --filter @relay/api run build
# Self-contained production node_modules for the API only (no devDependencies).
# --ignore-scripts: postinstall would re-run `prisma generate`, which is not needed:
# the generated client is already compiled into dist/.
RUN pnpm --filter @relay/api deploy --prod --legacy --ignore-scripts /out

# ---------- runtime: minimal image, non-root ----------
FROM node:${NODE_VERSION}-alpine AS runtime
# tini as PID 1 forwards SIGTERM to Node (graceful shutdown) and reaps zombies.
RUN apk add --no-cache tini
ENV NODE_ENV=production
ENV PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /out/package.json ./package.json
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /repo/apps/api/dist ./dist
# Migrations + Prisma config, so the release step can run `prisma migrate deploy`
# (prisma and dotenv are runtime dependencies for exactly this reason).
COPY --from=build --chown=node:node /repo/apps/api/prisma ./prisma
COPY --from=build --chown=node:node /repo/apps/api/prisma.config.ts ./prisma.config.ts
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/v1/health" >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/main.js"]
