# Local setup guide

## 1. Toolchain

```bash
node -v        # >= 24.11
corepack enable
pnpm -v        # 12.15.0 (from "packageManager")
psql --version # PostgreSQL 18
```

## 2. Install dependencies

```bash
pnpm install
```

This installs both apps from the single root lockfile and runs `prisma generate` in `apps/api` (postinstall). pnpm only runs dependency build scripts allowed in `pnpm-workspace.yaml` → `allowBuilds`.

## 3. Environment files

| File | From | Purpose |
|---|---|---|
| `infrastructure/.env` | `infrastructure/.env.example` | DB role password (used by `host-postgres-init.sh`; also the Docker alternative) |
| `apps/api/.env` | `apps/api/.env.example` | API runtime config (`DATABASE_URL`, `REDIS_URL`, `PORT`, `CORS_ORIGINS`) |
| `apps/web/.env.local` | `apps/web/.env.example` | `NEXT_PUBLIC_API_URL` |

Use the same password in `infrastructure/.env` (`POSTGRES_PASSWORD`) and `apps/api/.env` (`DATABASE_URL`). None of these files are committed.

## 4. Local services (no Docker)

**PostgreSQL 18** on `127.0.0.1:5432` — create the `relay` role and database once (asks for your sudo password):

```bash
bash infrastructure/host-postgres-init.sh
```

**Valkey** (Redis-compatible, Fedora's replacement for Redis) on `127.0.0.1:6379`. Not used by the code yet; install it now so it is ready for presence / Socket.IO:

```bash
# --disablerepo works around a broken pgdg19 repo key on this machine
sudo dnf install --disablerepo='pgdg*' valkey
sudo systemctl enable --now valkey
valkey-cli ping    # → PONG
```

`REDIS_URL=redis://127.0.0.1:6379` works unchanged with Valkey.

### Optional: Docker instead

If you prefer containers (or cannot install the services), `infrastructure/docker-compose.yml` runs Postgres on `127.0.0.1:5433` and Redis on `:6379`. Stop the local Valkey first (same port) and change `DATABASE_URL` to port 5433.

```bash
pnpm docker:up      # docker compose ... up -d
pnpm docker:logs    # follow logs (Ctrl+C to stop following)
pnpm docker:down    # stop containers — data stays in named volumes
```

`docker compose ... down -v` also deletes the volumes, i.e. **all local data**.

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

## 7. Sign-in

Email + password works as soon as the API and web are running: open http://localhost:3000 and choose "Create an account".
All sign-in logic lives in the API; `JWT_ACCESS_SECRET` in `apps/api/.env` is already generated on this machine.

Google and GitHub buttons appear only after you create an OAuth app and put its keys in **`apps/api/.env`**:

| Provider | Where to create it | Callback URL (local) | Variables |
|---|---|---|---|
| Google | Google Cloud Console → APIs & Services → Credentials → OAuth client ID (Web application) | `http://localhost:4000/api/v1/auth/google/callback` | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| GitHub | GitHub → Settings → Developer settings → OAuth Apps → New | `http://localhost:4000/api/v1/auth/github/callback` | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |

Restart `pnpm dev:api` after changing env values. For production use `https://<api-domain>/api/v1/auth/<provider>/callback` and set `API_PUBLIC_URL` / `WEB_URL`.
