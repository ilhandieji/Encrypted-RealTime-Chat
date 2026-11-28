# Database

> Models today: `User`, `Account`, `Session` (authentication). The server never stores messages (end-to-end encrypted, see [privacy-model.md](privacy-model.md)); the target model for profiles, contacts, devices, conversations and encrypted envelopes is in [BACKEND_ROADMAP.md](../BACKEND_ROADMAP.md#3-target-data-model); the project owner adds it phase by phase. This document describes the infrastructure.

## Stack

- PostgreSQL 18 installed on the host (default); the Docker image `postgres:18.7-alpine` is an optional alternative
- Prisma ORM **7.10** (`prisma`, `@prisma/client`, `@prisma/adapter-pg`) + `pg` driver
- `prisma@latest` is already v8 — always pin `@7` when adding Prisma packages.

## Files (all in `apps/api`)

| File | Role |
|---|---|
| `prisma/schema.prisma` | Generator + datasource; models go here |
| `prisma.config.ts` | Prisma CLI config: schema path, migrations path, `DATABASE_URL` (loads `.env` via `dotenv`) |
| `src/generated/prisma/` | Generated client (TypeScript, git-ignored) |
| `src/prisma/prisma.service.ts` | `PrismaClient` subclass with the `PrismaPg` adapter; connect on init, disconnect on shutdown |
| `src/prisma/prisma.module.ts` | `@Global()` module exporting `PrismaService` |

Generator settings: `provider = "prisma-client"`, `moduleFormat = "esm"`, `importFileExtension = "js"` — matching the API's ESM/`nodenext` setup.

The running app reads `DATABASE_URL` through `ConfigModule`; `prisma.config.ts` is only used by the CLI.

## Commands (`pnpm --filter @relay/api run <script>`)

| Script | Command | When |
|---|---|---|
| `prisma:validate` | `prisma validate` | Check the schema |
| `prisma:generate` | `prisma generate` | After every schema change (also runs on install/build) |
| `prisma:migrate` | `prisma migrate dev` | Local: create + apply a migration from schema changes |
| `prisma:deploy` | `prisma migrate deploy` | Production: apply committed migrations only |
| `prisma:studio` | `prisma studio` | Browse data locally |

## Migration workflow

1. Edit `prisma/schema.prisma`.
2. `pnpm --filter @relay/api run prisma:migrate -- --name <change>` → creates `prisma/migrations/<timestamp>_<change>/migration.sql` and applies it.
3. Review the SQL, commit the migration folder together with the schema.
4. Production applies it with `prisma migrate deploy` (see [deployment.md](deployment.md)).

`migrate dev` creates a temporary *shadow database*, so the DB role needs `CREATEDB` (the Docker user is a superuser; `host-postgres-init.sh` grants it on the host).

Never change the database by hand; every change goes through a migration.

## Connectivity check

`GET /api/v1/health/ready` runs `SELECT 1` through `PrismaService` (`$queryRaw`).
