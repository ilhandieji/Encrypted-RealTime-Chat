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
| PostgreSQL | Host PostgreSQL 18 (`127.0.0.1:5432`); Docker `:5433` is optional | Managed PostgreSQL (e.g. Railway) |
| Redis | Host Valkey (`127.0.0.1:6379`, Redis-compatible); Docker is optional | Managed Redis |

## API infrastructure (what exists today)

- `ConfigModule` (global) validates `.env` at startup and the app refuses to boot if it is wrong (`src/config/env.validation.ts`)
- Global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) and CORS from `CORS_ORIGINS`
- Swagger/OpenAPI at `/api/docs`
- Health: `GET /api/v1/health` (liveness) and `GET /api/v1/health/ready` (readiness, `SELECT 1`, 503 if the database is down)
- Graceful shutdown via `enableShutdownHooks()`; `PrismaService` disconnects on shutdown
- Logging uses Nest's built-in logger (no extra library)

## Frontend data layer (apps/web)

The UI never talks to a backend directly. It depends on one interface:

```text
UI (client components) → zustand stores → RelayClient (interface) → MockRelayClient today
                                                                   → HTTP + Socket.IO client later
```

| File | Role |
|---|---|
| `src/lib/relay/types.ts` | Domain types (User, Contact, Chat, Message, …) — the contract the NestJS API should match |
| `src/lib/relay/client.ts` | `RelayClient` interface + `RelayEvent` union (the realtime events Socket.IO will carry) |
| `src/lib/relay/mock/*` | In-memory backend: seed data, delivery ticks, typing, auto-replies, presence changes |
| `src/lib/relay/index.ts` | `getRelayClient()` — the single swap point for the real client |
| `src/stores/relay-store.ts` | Client cache built from `bootstrap()` + events; optimistic sending |
| `src/stores/settings-store.ts` | Persisted preferences (accent hue, text size, notifications, privacy) |

Routes (`src/app/(app)`): `/chats`, `/chats/[chatId]`, `/contacts`, `/dashboard`, `/profile`, `/settings/*`.
With Cache Components, layouts always render `{children}`; each page waits for data with `RequireReady`,
and anything that reads the URL sits in its own small `<Suspense>`.
