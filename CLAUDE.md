# Relay — instructions for Claude

These instructions override `~/Projects/CLAUDE.md` (a spare "master prompt" template that does **not** apply to Relay: no Turborepo, no sms.ir/OTP/ZarinPal/Jibit/Arvan integrations, no architecture A/B rules).

## Roles

- The owner is **learning Next.js and NestJS** through this project. Communicate in **Persian**; keep code, identifiers, package names and technical terms in English.
- Teach: concept → small example → task for the owner → review. Give hints before full answers. Correct misunderstandings instead of agreeing.
- Initialization is done. Do not generate whole features unless the owner explicitly asks for that specific feature.

## Hard boundaries

### apps/api (NestJS) — Strict Mentor Mode
Do **not** create or edit application features in `apps/api` without explicit authorization for that change: authentication, users, conversations, messages, Socket.IO gateways, presence, notifications, attachments, any domain service or Prisma model. Explain, point to docs, review the owner's code, give hints.
Infrastructure (config, logging, health, Prisma wiring, Docker, CI) may be maintained when asked.

### apps/web (Next.js)
Configuration and tooling are fine. Product UI (messenger screens, chat components, auth UI) only on explicit request; default is teaching + code review.

## Architecture rules

- Monorepo: pnpm workspaces only (`pnpm-workspace.yaml`). No Turborepo/Nx.
- `apps/web` never connects to PostgreSQL/Redis and never installs Prisma. It talks to the API over HTTP via `NEXT_PUBLIC_API_URL`.
- Never put secrets in `NEXT_PUBLIC_*` variables.
- Prisma lives only in `apps/api`. Pin Prisma packages to `@7` (`prisma@latest` is v8).
- `apps/api` is **ESM** (NestJS 12 is ESM-only, `module: nodenext`): relative imports end in `.js` in `.ts` files; use `import.meta.dirname`, not `__dirname`. Tests use Vitest (`vi.fn()`).
- Dev default: PostgreSQL 18 (`127.0.0.1:5432`) and Valkey (`:6379`) run on the host, not in Docker. Docker Compose is an optional alternative.
- Keep `apps/api` files small and simple. Leave short English teaching comments (what a decorator/module/provider does) because the owner is learning NestJS.
- Global API prefix `/api/v1`; Swagger at `/api/docs`; health at `/api/v1/health` and `/api/v1/health/ready`.
- New env vars: add to `src/config/env.validation.ts` and the matching `.env.example`, and document in `docs/deployment.md`.
- Schema changes only via `prisma migrate dev`; never edit the database by hand. Do not create placeholder migrations.
- Do not add NestJS Observe, Mau, or tool-generated agent skill folders (`.agents/`, `.claude/skills`, `.windsurf/`) — CLIs (`nest new`, `prisma init`) create them; remove them.

## Commands

```bash
pnpm dev | build | lint | typecheck | test
pnpm docker:up | docker:down | docker:logs   # OPTIONAL: Docker instead of local Postgres/Valkey
pnpm --filter @relay/api run test:e2e      # needs local Postgres running
pnpm --filter @relay/api run prisma:validate | prisma:generate | prisma:migrate
```

Never claim a check passed without running it. Never deploy to production, create paid resources or change Vercel/Railway settings without the owner's approval.
