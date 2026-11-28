# Deployment

The two apps deploy **independently**. Vercel hosts only Next.js; the NestJS API is a long-running Docker service (WebSockets cannot run on serverless functions).

## Environment variables

| Variable | App | Local | Vercel Preview | Vercel Production | Backend host |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | web | `http://localhost:4000/api/v1` | staging API URL | production API URL | — |
| `NODE_ENV` | api | `development` | — | — | `production` (set in image) |
| `PORT` | api | `4000` | — | — | provided by the platform |
| `DATABASE_URL` | api | `.env` | — | — | managed PostgreSQL URL |
| `REDIS_URL` | api | `.env` | — | — | managed Redis URL (when used) |
| `CORS_ORIGINS` | api | `http://localhost:3000` | — | — | Vercel production (+ preview) origins |

`NEXT_PUBLIC_*` values are public (inlined into the browser bundle). Secrets only live on the backend host.

## Frontend — Vercel

No `vercel.json` is needed. Project settings:

- **Root Directory:** `apps/web`
- **Framework Preset:** Next.js (auto-detected)
- Install/Build commands: defaults. Vercel detects pnpm from the root `pnpm-lock.yaml` + `packageManager` and installs from the workspace root.
- Env vars: `NEXT_PUBLIC_API_URL` separately for **Preview** and **Production**.

The Vercel CLI was **not authenticated** on the dev machine during setup. To link (no deployment happens):

```bash
pnpm dlx vercel@68 login
pnpm dlx vercel@68 link --cwd apps/web
pnpm dlx vercel@68 env add NEXT_PUBLIC_API_URL preview --cwd apps/web
```

Preview deploy (safe): `pnpm dlx vercel@68 --cwd apps/web`. Production (`--prod`) only after an explicit decision. Connecting the GitHub repository in the Vercel dashboard gives a preview per pull request.

## Backend — Docker (Railway or any Docker host)

Image: [`apps/api/Dockerfile`](../apps/api/Dockerfile), built from the **repository root**:

```bash
docker build -f apps/api/Dockerfile -t relay-api .
docker run --rm -p 4000:4000 --env-file apps/api/.env -e NODE_ENV=production relay-api
```

- Multi-stage: `build` (all deps, `prisma generate`, `nest build`, `pnpm deploy --prod`) → `runtime` (`node:24.18.0-alpine`, production deps + `dist/` only, non-root `node` user).
- `tini` is PID 1 and forwards `SIGTERM`; Nest shutdown hooks close the HTTP server and Prisma connections.
- Start command: `node dist/main.js`. Health check: `GET /api/v1/health`; readiness: `/api/v1/health/ready`.

Railway (when ready, not created yet): New service from the GitHub repo → Dockerfile path `apps/api/Dockerfile`, root directory = repo root, health check path `/api/v1/health`, add PostgreSQL/Redis plugins and the env vars above.

### Migrations in production

Once migrations exist, run `prisma migrate deploy` **before** the new version starts (e.g. Railway pre-deploy command). The runtime image does not contain the Prisma CLI (it is a devDependency), so choose one when the first migration lands:

1. move `prisma` to `dependencies` and use the pre-deploy command `npx prisma migrate deploy`, or
2. run `prisma migrate deploy` from CI against the production database.
