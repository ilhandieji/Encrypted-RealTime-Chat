# Architecture

## Application boundaries

```text
 Browser ──HTTP/JSON──►  apps/api (NestJS, long-running)  ──►  PostgreSQL (Prisma)
    │                         │
    │  (later) WebSocket ─────┘  Socket.IO  ──►  Redis (presence, pub/sub, adapter)
    │
    └── pages/assets ◄── apps/web (Next.js on Vercel)
```

| Concern | Owner | Rule |
|---|---|---|
| UI, routing, rendering | `apps/web` | Never talks to PostgreSQL or Redis; no Prisma |
| Business logic, data access, auth, realtime | `apps/api` | The only place that owns data |
| Database schema & migrations | `apps/api/prisma` | Prisma is installed only in `apps/api` |

## Frontend ↔ backend communication

- The web app reaches the API only through `NEXT_PUBLIC_API_URL` (e.g. `http://localhost:4000/api/v1`), read in `apps/web/src/lib/env.ts`.
- All API routes live under the global prefix `/api/v1` (versioned so `/api/v2` can coexist later).
- CORS: the API only accepts browser origins listed in `CORS_ORIGINS`.
- Server Components may call the API from the Vercel server; Client Components call it from the browser. Either way, the API is the single source of truth.

## Database ownership

PostgreSQL belongs to the API. `PrismaService` (`apps/api/src/prisma`) is the single `PrismaClient` instance, provided globally by `PrismaModule`. Prisma v7 connects through the `@prisma/adapter-pg` driver adapter (node-postgres). The generated client is TypeScript source in `apps/api/src/generated/prisma` (git-ignored, regenerated on install/build).

## Realtime architecture (planned, not implemented)

- Socket.IO gateways run inside the NestJS process — this is why the API must be a long-running server and cannot run as Vercel serverless functions.
- With more than one API instance, the Socket.IO Redis adapter fans events out across instances; Redis also holds presence.
- BullMQ (on Redis) for background jobs is a later phase.

## Infrastructure responsibilities

| Component | Local | Production |
|---|---|---|
| Next.js | `next dev` | Vercel (Root Directory `apps/web`) |
| NestJS | `nest start --watch` | Docker image `apps/api/Dockerfile` on Railway |
| PostgreSQL | Docker (`127.0.0.1:5433`) or host PostgreSQL 18 (`:5432`) | Managed PostgreSQL (e.g. Railway) |
| Redis | Docker (`127.0.0.1:6379`) | Managed Redis |

## API infrastructure (what exists today)

- `ConfigModule` (global) with fail-fast env validation — `src/config/env.validation.ts`
- Structured JSON logs with `nestjs-pino`, per-request `x-request-id`, credential headers redacted — `src/config/logger.config.ts`
- Global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`)
- Swagger/OpenAPI at `/api/docs` (JSON at `/api/docs-json`)
- Health: `GET /api/v1/health` (liveness), `GET /api/v1/health/ready` (readiness, `SELECT 1`)
- Graceful shutdown via `enableShutdownHooks()`; `PrismaService` disconnects on shutdown
