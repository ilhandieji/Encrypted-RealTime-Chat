# Backend guide (apps/api)

A map of the NestJS API for someone learning Nest. Read it next to the code: every file is small and has teaching comments.

## 1. The big picture

```text
node dist/main.js
      │
      ▼
src/main.ts ──► NestFactory.create(AppModule)          (the START of the program)
                    │
                    ▼
            src/app.module.ts                          (the ROOT module)
              ├─ ConfigModule   → reads .env, validates it (config/env.validation.ts)
              ├─ PrismaModule   → PrismaService (database client)   [global]
              ├─ HealthModule   → HealthController (GET /health, /health/ready)
              ├─ AuthModule     → AuthController (/auth/*), guards, sessions, OAuth
              ├─ UsersModule    → MeController (/me/*), UsersController (/users/:username)
              ├─ ContactsModule → ContactsController (/contacts/*), BlocksController (/blocks/*)
              ├─ DevicesModule  → DevicesController (/devices/*), UserDevicesController (/users/:id/devices, key-packages/claim)
              ├─ ConversationsModule → ConversationsController (/conversations/*), EnvelopesController (/envelopes)
              └─ RealtimeModule [global] → RealtimeGateway (Socket.IO /api/v1/socket), presence, pushes
```

- **Start:** `src/main.ts`. It creates the app, sets global settings (prefix, CORS, pipes, Swagger) and listens on `PORT`.
- **Root:** `src/app.module.ts`. Nest starts from this module and follows `imports` to discover everything else.
- **A new feature** = a new folder with its own module (`xxx.module.ts`, `xxx.controller.ts`, `xxx.service.ts`), added to the `imports` list of `AppModule`.

## 2. The four ideas you need

| Idea | In one sentence | Example here |
|---|---|---|
| Module | A box that groups controllers and providers | `HealthModule`, `PrismaModule` |
| Controller | Maps an HTTP route to a method | `HealthController` (`@Get('ready')`) |
| Provider | A class Nest can create and hand to others (marked `@Injectable()`) | `PrismaService` |
| Dependency injection | You declare what you need in the constructor, Nest supplies it | `constructor(private readonly prisma: PrismaService)` |

## 3. How dependency injection resolved `HealthController`

1. `AppModule` imports `PrismaModule`, which lists `PrismaService` in `providers` and `exports`.
2. `PrismaModule` is `@Global()`, so every module can use what it exports without importing it.
3. `PrismaService` itself needs `ConfigService` (its constructor parameter). `ConfigModule.forRoot({ isGlobal: true })` provides it.
4. Nest builds the objects in dependency order: `ConfigService` → `PrismaService` → `HealthController`.
5. The constructor parameter *type* (`PrismaService`) is what Nest looks up. This works because `tsconfig.json` has `emitDecoratorMetadata: true`.

## 4. Life of one request

`GET /api/v1/health/ready`

1. Express receives the request (Nest uses Express under the hood).
2. The global prefix `api/v1` is stripped; CORS headers are applied.
3. Global pipes run (`ValidationPipe`). There is no body here, so nothing happens. With a DTO body this is where validation happens.
4. The router finds `HealthController.readiness()`.
5. The method runs `SELECT 1` through `PrismaService`. On failure it throws `ServiceUnavailableException`.
6. Nest turns the return value into JSON (or the exception into a 503 JSON error).

## 4b. Life of the application

| Moment | What runs |
|---|---|
| Start | `ConfigModule` validates `.env` (app refuses to boot if invalid) → providers are created → `PrismaService.onModuleInit()` connects to the database → routes are mapped → `listen` |
| Stop (SIGTERM) | `enableShutdownHooks()` makes Nest call `PrismaService.onModuleDestroy()` → database connections close |

## 5. File by file

| File | What it does |
|---|---|
| `src/main.ts` | Program entry. Creates the app; prefix `api/v1`; CORS from `CORS_ORIGINS`; global `ValidationPipe`; shutdown hooks; Swagger at `/api/docs`; listens on `PORT`. |
| `src/app.module.ts` | Root module. Imports `ConfigModule`, `PrismaModule`, `HealthModule`. |
| `src/config/env.validation.ts` | Class with the required env variables and rules (`class-validator` decorators). `validateEnv` throws at startup if something is wrong. |
| `src/prisma/prisma.service.ts` | The one `PrismaClient`. Builds the `pg` driver adapter from `DATABASE_URL`; connects on start, disconnects on stop. |
| `src/prisma/prisma.module.ts` | Provides and exports `PrismaService`; `@Global()`. |
| `src/health/health.controller.ts` | `GET /health` (alive) and `GET /health/ready` (database reachable, else 503). |
| `src/health/health.module.ts` | Registers `HealthController`. |
| `src/app.setup.ts` | `configureApp()`: prefix, CORS, `cookie-parser`, `ValidationPipe`. Used by `main.ts` and the e2e tests, so tests run like production. |
| `src/auth/auth.controller.ts` | `POST /auth/register`, `/login`, `/refresh`, `/logout`, `/logout-all`; `GET /auth/me`, `/providers`, `/:provider`, `/:provider/callback`. |
| `src/auth/session.service.ts` | Session rows: create, rotate the refresh token (theft detection), revoke. |
| `src/auth/token.service.ts` | Signs/verifies the 15-minute access JWT (`@nestjs/jwt`). |
| `src/auth/auth-cookies.ts`, `auth.constants.ts` | Cookie names, lifetimes and options in one place. |
| `src/auth/access-token.guard.ts`, `current-user.decorator.ts` | `@UseGuards(AccessTokenGuard)` + `@CurrentUser()` for protected routes. |
| `src/auth/origin.guard.ts` | Global CSRF check on the `Origin` header. |
| `src/auth/oauth/*` | Google/GitHub OAuth (state + PKCE) and the `returnTo` check. |
| `src/auth/password.ts` | scrypt password hashing. |
| `src/users/users.service.ts`, `me.controller.ts`, `users.controller.ts` | Profile, presence preference, privacy settings, bootstrap, user lookup by username. |
| `src/users/user-views.ts` | The JSON shapes sent to the browser (`toMe` with email, `toPublicUser` without). New columns are never exposed by accident. |
| `src/users/username.ts` | Generates a free username at sign-up. |
| `src/contacts/contacts.service.ts` | Friend requests, accept/decline, remove, block/unblock. Both rows of a relationship change in one `$transaction`. |
| `src/contacts/contacts.controller.ts`, `blocks.controller.ts` | `/contacts`, `/contacts/requests…`, `/blocks/:userId`. |
| `src/devices/devices.service.ts` | E2EE device directory: register, attach (signed challenge), list, revoke, KeyPackage upload and claim. |
| `src/devices/key-package-validator.ts` | Checks uploaded MLS KeyPackages with `ts-mls` (ciphersuite, credential, signature key, signature, lifetime). |
| `src/devices/devices.constants.ts` | Ciphersuite, limits, credential identity format. |
| `test/helpers/test-key-packages.ts` | Makes real KeyPackages for tests. |
| `src/conversations/conversations.service.ts` | The MLS delivery service: create conversations, order commits by epoch, fan out encrypted envelopes, leave groups. |
| `src/conversations/envelopes.service.ts` | Per-device mailbox (fetch, ack = delete) and the hourly `@Cron` cleanup of expired envelopes. |
| `src/conversations/mls-message-validator.ts` | Checks the outside of MLS messages (Welcome / commit / application, group, epoch). |
| `test/helpers/mls-client.ts` | A tiny MLS client used by the e2e tests. |
| `src/realtime/realtime.gateway.ts` | WebSocket "controller": cookie + Origin check on connect, rooms, typing relay. |
| `src/realtime/realtime.service.ts` | `toUsers` / `toDevices` / `disconnect`: how other services push events. |
| `src/realtime/presence.service.ts`, `presence-notifier.ts` | Who is online (Valkey sorted sets + heartbeat) and telling friends. |
| `src/realtime/relay-io.adapter.ts` | Socket.IO server options (CORS) and the Redis adapter for several instances. |
| `src/prisma/prisma-errors.ts` | `isUniqueViolation()` for Prisma `P2002` → 409. |
| `prisma/migrations/` | SQL history created by `prisma migrate dev` (models `User`, `Account`, `Session`; profile and privacy fields on `User`, `Contact`, `Device`, `KeyPackage`, `Conversation`, `ConversationMember`, `ConversationDevice`, `Envelope`). Commit it, never edit it. |
| `src/generated/prisma/` | Code generated by `prisma generate`. Git-ignored. Never edit. |
| `prisma/schema.prisma` | Database models (none yet) and generator settings. |
| `prisma.config.ts` | Settings for the Prisma **CLI** only (schema path, migrations path, `DATABASE_URL`). The running app does not read it. |
| `test/app.e2e-spec.ts` | End-to-end test: starts the app and sends real HTTP requests. |
| `src/config/env.validation.spec.ts` | Unit test for `validateEnv`. |
| `nest-cli.json` | Nest CLI settings (source root, clean `dist` before build). |
| `tsconfig.json` / `tsconfig.build.json` | TypeScript settings. `nodenext` = ESM, so relative imports end in `.js`. The build config excludes tests. |
| `vitest.config.ts` / `vitest.config.e2e.ts` | Test runner settings: unit tests (`*.spec.ts`) and e2e tests (`*.e2e-spec.ts`). |

## 6. Commands (run from the repo root)

| Command | Purpose |
|---|---|
| `pnpm dev:api` | Start with auto-restart on file changes |
| `pnpm --filter @relay/api test` | Unit tests |
| `pnpm --filter @relay/api test:e2e` | E2E tests (needs local PostgreSQL running) |
| `pnpm --filter @relay/api typecheck` / `lint` | Static checks |
| `pnpm --filter @relay/api build` | Compile to `dist/` |

## 7. Things that surprise beginners

- **Tests do not run `main.ts`.** That is why the shared settings live in `configureApp()` (`src/app.setup.ts`); call it on the test app.
- **ESM:** a relative import must end in `.js` even though the file is `.ts`.
- **Forgetting to register:** a controller that is not in a module's `controllers`, or a module not in `imports`, simply does not exist. No error, just a 404.
- **Forgetting `@Injectable()`** or the provider in `providers` gives `Nest can't resolve dependencies of ...` at startup.
- **Order of decorators and types:** DI uses the constructor parameter's type, so `import type` would break injection. Use a normal `import`.
