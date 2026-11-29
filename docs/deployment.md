# Deployment

The two apps deploy **independently**. Vercel hosts only Next.js; the NestJS API is a long-running Docker service (WebSockets cannot run on serverless functions).

## Environment variables

| Variable | App | Local | Vercel Preview | Vercel Production | Backend host |
|---|---|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | web | `http://localhost:4000/api/v1` | staging API URL | production API URL | — |
| `NODE_ENV` | api | `development` | — | — | `production` (set in image) |
| `PORT` | api | `4000` | — | — | provided by the platform |
| `DATABASE_URL` | api | `.env` | — | — | managed PostgreSQL URL |
| `REDIS_URL` | api | `.env` (Valkey) | — | — | managed Redis/Valkey URL — needed for presence and Socket.IO across several instances |
| `JWT_ACCESS_SECRET` | api | `.env` (generated) | — | — | secret, `openssl rand -hex 32` |
| `WEB_URL` | api | `http://localhost:3000` | — | — | production web URL (OAuth redirects back here) |
| `API_PUBLIC_URL` | api | `http://localhost:4000` | — | — | public API origin (OAuth callback URLs) |
| `COOKIE_DOMAIN` | api | unset | — | — | parent domain, e.g. `.relay.com` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | api | `.env` (optional) | — | — | OAuth app |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | api | `.env` (optional) | — | — | OAuth app |
| `CORS_ORIGINS` | api | `http://localhost:3000` | — | — | Vercel production (+ preview) origins |
| `TRUST_PROXY_HOPS` | api | unset (1) | — | — | `2` when Vercel forwards `/api/v1` (Vercel + Railway edge) |
| `RELAY_API_ORIGIN` | web | unset | — | API origin, only without a custom domain | — |
| `NEXT_PUBLIC_SOCKET_URL` | web | unset | — | API origin, only without a custom domain | — |

`NEXT_PUBLIC_*` values are public (inlined into the browser bundle). Every secret (`JWT_ACCESS_SECRET`, OAuth secrets) lives only on the backend host; the web app has no secrets.

### Without a custom domain (current setup)

Production runs on `relay-web-blue.vercel.app` (Vercel, `fra1`) and `api-production-59a5020f.up.railway.app` (Railway, EU West). To keep the auth cookies first-party:

- **HTTP goes through Vercel.** `NEXT_PUBLIC_API_URL=https://relay-web-blue.vercel.app/api/v1`; `next.config.ts` rewrites `/api/v1/*` to `RELAY_API_ORIGIN` (server-side env). The API's `Set-Cookie` therefore lands on the Vercel domain, and `proxy.ts` sees `relay_session`. `API_PUBLIC_URL` is the Vercel origin too, so OAuth callbacks come back through the rewrite.
- **The WebSocket goes straight to Railway** (`NEXT_PUBLIC_SOCKET_URL`), because Vercel rewrites cannot proxy WebSockets. That host has no cookies, so before each (re)connect the browser fetches `GET /auth/socket-token`: a 60-second JWT with `use: "socket"` that only the gateway accepts (never as an access token). The gateway still checks `Origin`.
- **`TRUST_PROXY_HOPS=2`** on the API so the login rate limit sees the client IP behind Vercel + Railway's edge. Trade-off: someone calling the Railway URL directly can forge `X-Forwarded-For` to dodge the login rate limit. A shared custom domain (below) removes the proxy and this trade-off.
- Preview deployments do not get working sign-in in this mode (their origin differs from `NEXT_PUBLIC_API_URL`).

### With a custom domain

Auth cookies need web and API under **one parent domain** (e.g. `relay.com` and `api.relay.com`, with `COOKIE_DOMAIN=.relay.com`) and HTTPS. A `*.vercel.app` web URL with an API on another domain will not keep users signed in. The API trusts one proxy hop in production (`trust proxy`), so the login rate limit sees the real client IP.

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

Railway: service from the GitHub repo → Dockerfile path `apps/api/Dockerfile`, root directory = repo root, region EU West, health check path `/api/v1/health`, PostgreSQL + Redis services in the same project and region, `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `REDIS_URL=${{Redis.REDIS_URL}}` and the env vars above. The Dockerfile uses no BuildKit cache mounts because Railway requires service-specific cache ids.

### Migrations in production

`prisma` and `dotenv` are runtime dependencies and the image contains `prisma/` + `prisma.config.ts`, so the API service runs migrations itself as a **pre-deploy command** (Railway runs it before the new version takes traffic, with the service's variables and private network):

```bash
npx --no-install prisma migrate deploy
```

## WebSockets

The API serves Socket.IO at `/api/v1/socket` (WebSocket transport). The host must allow WebSocket upgrades (Railway does). With more than one instance set `REDIS_URL`; sticky sessions are not needed because the browser uses the WebSocket transport directly.

## Production checklist

- **Migrations**: run by the Railway pre-deploy command `npx --no-install prisma migrate deploy` (see above).
- **Secrets**: `JWT_ACCESS_SECRET` (new random value), `DATABASE_URL`, `REDIS_URL`, OAuth keys — on the backend host only.
- **Domains**: web and API under one parent domain over HTTPS, `COOKIE_DOMAIN=.yourdomain`, `CORS_ORIGINS` = the web origin(s), `WEB_URL` and `API_PUBLIC_URL` set; OAuth callback URLs point to the API.
- **Web build**: `NEXT_PUBLIC_API_URL` must be the final https API URL at build time — the Content-Security-Policy allows network access only to that origin (and its `wss:` socket), and adds `upgrade-insecure-requests` for https.
- **Swagger** is off when `NODE_ENV=production`.
- **Dependencies**: keep the `packageExtensions` entry for `ts-mls` in `pnpm-workspace.yaml` until the library declares `@noble/hashes` itself.
- Before real users: the independent review listed in `docs/security-review.md`.
