# Local setup guide

## 1. Toolchain

```bash
node -v        # >= 24.11
corepack enable
pnpm -v        # 12.15.0 (from "packageManager")
docker compose version
```

## 2. Install dependencies

```bash
pnpm install
```

This installs both apps from the single root lockfile and runs `prisma generate` in `apps/api` (postinstall). pnpm only runs dependency build scripts allowed in `pnpm-workspace.yaml` → `allowBuilds`.

## 3. Environment files

| File | From | Purpose |
|---|---|---|
| `infrastructure/.env` | `infrastructure/.env.example` | Credentials for the Docker containers |
| `apps/api/.env` | `apps/api/.env.example` | API runtime config (`DATABASE_URL`, `REDIS_URL`, `PORT`, `CORS_ORIGINS`) |
| `apps/web/.env.local` | `apps/web/.env.example` | `NEXT_PUBLIC_API_URL` |

Use the same password in `infrastructure/.env` (`POSTGRES_PASSWORD`) and `apps/api/.env` (`DATABASE_URL`). None of these files are committed.

## 4. Start PostgreSQL and Redis

```bash
pnpm infra:up      # docker compose ... up -d
pnpm infra:logs    # follow logs (Ctrl+C to stop following)
pnpm infra:down    # stop containers — data stays in named volumes
```

Wait until both show `(healthy)`:

```bash
docker compose -f infrastructure/docker-compose.yml --env-file infrastructure/.env ps
```

`docker compose ... down -v` also deletes the volumes, i.e. **all local data**.

### Alternative: PostgreSQL installed on the host

This machine also runs PostgreSQL 18 on `127.0.0.1:5432`. To create the `relay` role and database there (same credentials as `infrastructure/.env`):

```bash
bash infrastructure/host-postgres-init.sh
```

Then switch `DATABASE_URL` in `apps/api/.env` to the commented `:5432` line.

## 5. Run the apps

```bash
pnpm dev           # both
pnpm dev:api       # only NestJS  → http://localhost:4000
pnpm dev:web       # only Next.js → http://localhost:3000
```

## 6. Verify

```bash
curl http://localhost:4000/api/v1/health
curl http://localhost:4000/api/v1/health/ready   # "database": {"status": "up"}
```

Swagger UI: http://localhost:4000/api/docs

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm --filter @relay/api run test:e2e
```
