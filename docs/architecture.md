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

## Authentication (owned by the API)

```text
Browser ──POST /auth/login|register──► apps/api ──► PostgreSQL (User, Account, Session)
   ▲                                      │
   └──── Set-Cookie (httpOnly): relay_access, relay_refresh, relay_session ◄┘
Browser ──any API call (cookies attached automatically)──► AccessTokenGuard
```

No NextAuth. `apps/web` only shows the forms and sends anonymous visitors to `/login`.

| Cookie | Holds | Lifetime | Path | Purpose |
|---|---|---|---|---|
| `relay_access` | JWT HS256 `{ sub, sid }` | 15 min | `/` | Proves who is calling. Checked by `AccessTokenGuard` (signature, expiry, session still exists) |
| `relay_refresh` | 32 random bytes (only its SHA-256 is in `Session`) | 30 days, sliding | `/api/v1/auth` | Gets a new access token at `POST /auth/refresh` |
| `relay_session` | `1` (no secret) | 30 days | `/` | Lets `apps/web/src/proxy.ts` redirect anonymous visitors. Never trusted by the API |
| `relay_oauth` | OAuth `state` + PKCE verifier | 10 min | `/api/v1/auth` | Only during a Google/GitHub sign-in |

Rules:
- All cookies are `httpOnly` (JavaScript cannot read them, so XSS cannot steal a token), `SameSite=Lax`, `Secure` in production. In production web and API must share a parent domain (`app.relay.com` / `api.relay.com`) and `COOKIE_DOMAIN=.relay.com`.
- **Rotation:** each refresh replaces the refresh token. Presenting an already-rotated token more than 10 s later is treated as theft: every session of that user is deleted. Within 10 s it is the "two tabs refreshed at once" race and only gets 401.
- **Logout** deletes the `Session` row; because the guard checks the row, the access token stops working at once. `POST /auth/logout-all` signs out every device.
- **CSRF:** SameSite cookies plus `OriginGuard` (global) — a non-GET request with a foreign `Origin` gets 403.
- **Rate limit:** register, login and refresh allow 10 requests per minute per IP (`@nestjs/throttler`).
- **OAuth** (`src/auth/oauth/`): authorization-code flow with `state` and PKCE, written with plain `fetch`. A provider is enabled only when its keys are set; a provider email is linked to an existing account only if the provider marks it verified. `returnTo` must be an internal path.
- Protect a new route with `@UseGuards(AccessTokenGuard)` and read the user with `@CurrentUser()`. The Socket.IO gateway will use `TokenService.verifyAccess()` on the same cookie.
- Web side: `src/lib/api.ts` (`apiFetch`, `credentials: "include"`, one automatic refresh on 401) and `src/stores/auth-store.ts` (`/auth/me`, logout).

## End-to-end encryption (planned)

Messages are encrypted on the device with MLS (`ts-mls`); the API only stores public keys, routes encrypted envelopes and deletes them after delivery. History lives in the browser (IndexedDB). Details and threat model: [privacy-model.md](privacy-model.md); build order: [BACKEND_ROADMAP.md](../BACKEND_ROADMAP.md).

## Realtime (Socket.IO)

- The gateway runs inside the NestJS process (`src/realtime/`), path `/api/v1/socket` — another reason the API is a long-running server, not serverless.
- Authentication is the same httpOnly `relay_access` cookie as HTTP, checked at the handshake together with the `Origin` header.
- Sockets only carry small notifications (`envelopes`, `conversations`, `contact`, `user`, `me`, `presence`) and encrypted typing signals; message content still travels as encrypted envelopes over HTTP.
- With more than one API instance, the Socket.IO Redis adapter (Valkey) fans events out across instances; Valkey also holds presence (sorted sets with a 30 s heartbeat).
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
UI (client components) → zustand stores → RelayClient (interface) → ApiRelayClient
                                                                   (stub today, HTTP + Socket.IO later)
```

| File | Role |
|---|---|
| `src/lib/relay/types.ts` | Domain types (User, Contact, Chat, Message, …) — the contract the NestJS API should match |
| `src/lib/relay/client.ts` | `RelayClient` interface + `RelayEvent` union (the realtime events Socket.IO will carry) |
| `src/lib/relay/api-client.ts` | `ApiRelayClient`: talks to the NestJS API. A stub for now; every method fails with "not implemented yet" |
| `src/lib/relay/index.ts` | `getRelayClient()` — the single swap point for the real client |
| `src/stores/relay-store.ts` | Client cache built from `bootstrap()` + events; optimistic sending |
| `src/stores/settings-store.ts` | Persisted preferences (accent hue, text size, notifications, privacy) |

Routes (`src/app/(app)`): `/chats`, `/chats/[chatId]`, `/contacts`, `/dashboard`, `/profile`, `/settings/*`.
With Cache Components, layouts always render `{children}`; each page waits for data with `RequireReady`,
and anything that reads the URL sits in its own small `<Suspense>`.
