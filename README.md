# Relay

Relay is a realtime messaging application. This repository is a **pnpm monorepo** with two independent applications:

| App | Path | Tech | Hosted on |
|---|---|---|---|
| Web | [`apps/web`](apps/web) | Next.js 16 (App Router), React 19, Tailwind CSS 4, shadcn/ui | Vercel |
| API | [`apps/api`](apps/api) | NestJS 12 (ESM), Prisma ORM 7, PostgreSQL, Swagger | Railway (Docker) |

Local dev uses **PostgreSQL 18 and Valkey (Redis-compatible) installed on your machine** — no Docker needed. A Docker Compose alternative lives in [`infrastructure/`](infrastructure).

> Status: **initialization complete, no product features yet.** Messaging, auth, conversations, presence etc. are built next.

## Prerequisites

- Node.js `>= 24.11` (developed on 24.18)
- pnpm `12.15.0` (`corepack enable` picks it up from `packageManager`)
- PostgreSQL 18 and Valkey (or Redis) running locally — see [setup guide](docs/setup-guide.md)
- Docker is optional (only for the Compose alternative and for building the API image)

## Quick start

```bash
pnpm install
cp infrastructure/.env.example infrastructure/.env   # set POSTGRES_PASSWORD (used for the DB role)
cp apps/api/.env.example apps/api/.env               # same password in DATABASE_URL
cp apps/web/.env.example apps/web/.env.local
bash infrastructure/host-postgres-init.sh            # once: create role + database on local Postgres
pnpm dev
```

- Web: http://localhost:3000
- API health: http://localhost:4000/api/v1/health · readiness: `/api/v1/health/ready`
- Swagger UI: http://localhost:4000/api/docs

## Root scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Runs `dev` in every app in parallel (`dev:web`, `dev:api` for one) |
| `pnpm build` | Production build of all apps |
| `pnpm lint` | ESLint (web), oxlint (api) |
| `pnpm typecheck` | `tsc --noEmit` in every app |
| `pnpm test` | Vitest unit tests (api) |
| `pnpm docker:up` / `docker:down` / `docker:logs` | Optional: Postgres + Redis in Docker Compose instead of local services |

## Documentation

- [Privacy model](docs/privacy-model.md) — E2EE (MLS), what the server stores and never stores
- [Security review](docs/security-review.md) — internal review, known limitations, checklist for an external audit
- [Backend roadmap](BACKEND_ROADMAP.md) — every frontend feature the API still needs, in phases
- [Architecture](docs/architecture.md)
- [Setup guide](docs/setup-guide.md)
- [Backend guide](docs/backend-guide.md) — file-by-file map of the NestJS API
- [Database design](docs/database-design.md)
- [Deployment](docs/deployment.md)
