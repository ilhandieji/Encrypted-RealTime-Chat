# Relay

Relay is a realtime messaging application. This repository is a **pnpm monorepo** with two independent applications:

| App | Path | Tech | Hosted on |
|---|---|---|---|
| Web | [`apps/web`](apps/web) | Next.js 16 (App Router), React 19, Tailwind CSS 4, shadcn/ui | Vercel |
| API | [`apps/api`](apps/api) | NestJS 12 (ESM), Prisma ORM 7, PostgreSQL, Swagger | Railway (Docker) |

Local infrastructure (PostgreSQL 18 + Redis 8) runs in Docker Compose: [`infrastructure/`](infrastructure).

> Status: **initialization complete, no product features yet.** Messaging, auth, conversations, presence etc. are built next.

## Prerequisites

- Node.js `>= 24.11` (developed on 24.18)
- pnpm `12.15.0` (`corepack enable` picks it up from `packageManager`)
- Docker + Docker Compose v2+

## Quick start

```bash
pnpm install
cp infrastructure/.env.example infrastructure/.env   # set POSTGRES_PASSWORD
cp apps/api/.env.example apps/api/.env               # same password in DATABASE_URL
cp apps/web/.env.example apps/web/.env.local
pnpm infra:up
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
| `pnpm infra:up` / `infra:down` / `infra:logs` | Docker Compose for Postgres + Redis |

## Documentation

- [Architecture](docs/architecture.md)
- [Setup guide](docs/setup-guide.md)
- [Database design](docs/database-design.md)
- [Deployment](docs/deployment.md)
