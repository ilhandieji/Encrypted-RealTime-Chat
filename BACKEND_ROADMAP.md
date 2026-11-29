# Backend roadmap

The web app (`apps/web`) already has every screen: chats, contacts, dashboard, profile and settings. It talks to the backend only through the `RelayClient` interface (`apps/web/src/lib/relay/client.ts`), implemented today by `ApiRelayClient`, a stub whose methods fail with "not implemented yet".

Relay is **privacy-first and end-to-end encrypted**. Read [docs/privacy-model.md](docs/privacy-model.md) first: the server never sees message content and keeps no message history. That decides where each feature runs:

| Where it runs | Meaning |
|---|---|
| **server** | A normal API feature on data the server is allowed to know |
| **E2EE** | An encrypted MLS message created on one device and read on others; the server only relays an envelope |
| **client** | Computed only on the device, from its local history |

> Status legend: ✅ done · ⏳ todo · 🔜 later (not in the UI yet)

---

## 1. Conventions

- **Routes** live under `/api/v1`. Every route except `/auth/*` and `/health*` uses `@UseGuards(AccessTokenGuard)` and `@CurrentUser()`.
- **Input** is a DTO with `class-validator` and `@ApiProperty()`; the global `ValidationPipe` rejects unknown fields.
- **Binary data** (KeyPackages, MLS messages) travels as base64url strings in JSON and is stored as Prisma `Bytes`. The server validates size and format, never content.
- **Output** shapes follow `apps/web/src/lib/relay/types.ts` for profile and contact data. **Never return another user's email.**
- **Errors**: Nest exceptions; Prisma `P2002` → `409`.
- **Authorization** lives in services ("is this device mine?", "is this user a member of this conversation?").
- **Privacy**: no IP addresses stored, no plaintext or ciphertext in logs, no analytics.
- **Tests**: unit tests with a fake Prisma (`vi.fn()`); e2e tests with two real users (`request.agent`, see `apps/api/test/auth.e2e-spec.ts`).

---

## 2. Gap table

### `RelayClient` methods (21)

| Method | Runs | Backend part | Phase | Status |
|---|---|---|---|---|
| `bootstrap` | server + client | `GET /me/bootstrap` (me, privacy, contacts) + `GET /conversations` + the local encrypted history | 1–4 | ✅ |
| `subscribe` | server | Socket.IO: "envelopes waiting", presence, contact and conversation changes | 5 | ✅ |
| `sendMessage` | E2EE | encrypt locally → `POST /conversations/:id/messages` (fan-out to every member device) | 4 | ✅ |
| `editMessage` | E2EE | encrypted "edit" control message; only the author's devices accept it | 4 | ✅ |
| `deleteMessage` | E2EE | encrypted "delete" control message; each device removes its copy | 4 | ✅ |
| `toggleReaction` | E2EE | encrypted "reaction" control message | 4 | ✅ |
| `markRead` | E2EE + client | local unread reset; encrypted read receipt only if both users enabled read receipts | 4 | ✅ |
| `setTyping` | E2EE | ephemeral encrypted signal over the socket, never stored | 5 | ✅ |
| `openDirectChat` | server + E2EE | `POST /conversations/direct` (idempotent) + MLS group creation with Welcome envelopes | 4 | ✅ |
| `createGroup` | server + E2EE | `POST /conversations/groups` + MLS group creation with Welcome envelopes | 4 | ✅ |
| `updateChatFlags` | client | pinned / muted / archived are stored on the device | 4 | ✅ |
| `markUnread` | client | stored on the device | 4 | ✅ |
| `leaveOrDeleteChat` | server + E2EE | group: MLS commit removing my devices + `DELETE /conversations/:id/members/me`; direct: hide locally | 4 | ✅ |
| `sendContactRequest` | server | `POST /contacts/requests` | 2 | ✅ |
| `respondToRequest` | server | `POST /contacts/requests/:userId/accept` or `/decline` | 2 | ✅ |
| `removeContact` | server | `DELETE /contacts/:userId` | 2 | ✅ |
| `blockUser` | server | `POST /blocks/:userId` | 2 | ✅ |
| `unblockUser` | server | `DELETE /blocks/:userId` | 2 | ✅ |
| `updateProfile` | server | `PATCH /me` | 1 | ✅ |
| `setPresence` | server | `PATCH /me/presence` | 1 | ✅ |
| `updatePrivacy` (was `setReadReceipts`) | server | `PATCH /me/privacy`: read receipts, last seen, contact requests (the receipts themselves are E2EE) | 1 | ✅ |

### Realtime events delivered to the store (11)

| `RelayEvent` | Produced by | Phase | Status |
|---|---|---|---|
| `message.created` | the client, after decrypting an envelope it was told about by push | 4–5 | ✅ |
| `message.updated` | the client, after decrypting an edit / delete / reaction | 4–5 | ✅ |
| `message.status` | sent = API accepted; delivered = encrypted delivery receipt (`recv`) from a device of every other member; read = encrypted read receipt (only if both share receipts) | 4–5 | ✅ |
| `chat.upserted` | server event (conversation created, member joined/left) + local changes | 5 | ✅ |
| `chat.removed` | server event (removed from conversation) or local hide | 5 | ✅ |
| `typing` | the client, after decrypting an ephemeral typing signal | 5 | ✅ |
| `presence` | server event (online/away/dnd/offline, filtered by privacy) | 5 | ✅ |
| `user.upserted` | server event (a contact changed their profile) | 5 | ✅ |
| `contact.upserted` | server event (request, accept, block) | 5 | ✅ |
| `contact.removed` | server event (remove, cancel, decline, unblock) | 5 | ✅ |
| `me.updated` | server event (my profile/presence/privacy changed on another device) | 5 | ✅ |

### UI features outside the client interface

| UI feature | Where in `apps/web` | Runs | Phase |
|---|---|---|---|
| Sign up, sign in, sign out, Google, GitHub | `(auth)/*`, `stores/auth-store.ts` | server | ✅ 0 |
| Privacy: who sees last seen, who may send requests | `settings/privacy` | server | ✅ 1 |
| Find a user by username | `add-contact-dialog.tsx` | server (no email in the result; blocked users look unknown) | ✅ 1–2 |
| Group info: members, owner | `chat-info-sheet.tsx` | server (membership) + client (title inside MLS) | ✅ 4 |
| Message history | `message-list.tsx` | client (encrypted IndexedDB) | ✅ 4 |
| Search "chats and messages" | `chat-list.tsx` | client (all local messages, highlighted) | ✅ 6 |
| Dashboard weekly activity | `dashboard/weekly-activity.tsx` | client (local history) | ✅ 6 |
| Export my data | `settings/account` | client (local history) + `GET /me/export` (account data only) | ✅ 6 |
| Desktop notifications | `notification-bridge.tsx` | client (from decrypted messages, now instant) | ✅ 5 |
| Device list, safety numbers, "new device" warnings | `settings/devices`, `user-profile-panel.tsx` | server (devices) + client (fingerprints) | ✅ 3 |
| "History is stored only on this device" notice | `chats/page.tsx`, `settings/devices` | client | ✅ 4 |
| Change email | `settings/account` (read-only row) | server | 🔜 |

Settings that stay on the device by design: theme, accent, text size, wallpaper, Enter-to-send, notification switches, chat flags (pinned, muted, archived), unread state.

---

## 3. Target server data model

You add it phase by phase in `apps/api/prisma/schema.prisma` (`pnpm --filter @relay/api run prisma:migrate --name <change>`). There is **no `Message` or `Reaction` table**: messages exist on the server only as envelopes in transit.

**`User`** (extend)
- ✅ `username` `@unique` (3–20, `[a-z0-9._]`, generated on sign-up, editable), `displayName` (renamed from `name`), `about` (≤ 140), `avatarColor` (enum). The provider avatar URL (`image`) was dropped.
- `presencePreference` (online, away, dnd, invisible), `lastSeenAt`.
- Privacy: `readReceipts` (bool), `lastSeenVisibility` (everyone, contacts, nobody), `contactRequestsFrom` (everyone, nobody).
- `email` is only ever returned to its owner.

**`Device`** ✅ (stores `signaturePublicKey` instead of a full credential; the credential is inside each KeyPackage)
- `userId`, `name` (from the browser, e.g. "Firefox on Linux"), `credential` (`Bytes`, MLS public credential / signature key), `createdAt`, `lastSeenAt`, `revokedAt?`.
- A `Session` row points to the device it signed in on (`deviceId`), so revoking a device signs it out.

**`KeyPackage`** ✅
- `deviceId`, `data` (`Bytes`), `lastResort` (bool), `createdAt`. One-time packages are deleted when claimed; the last-resort one is reused when the pool is empty.

**`Contact`** ✅ — one row per side: `ownerId`, `userId`, `status` (friend, incoming, outgoing, blocked), `since`; `@@id([ownerId, userId])`; both sides changed in one `$transaction`.

**`Conversation`**
- `kind` (direct, group), `groupId` (MLS group id, `@unique`), `epoch` (BigInt, last accepted commit), `ownerId?`, `directKey?` `@unique` (sorted user-id pair), `createdAt`.
- Titles and avatar colors of groups are **inside the encrypted group context**, not on the server.

**`ConversationMember`** — `conversationId`, `userId`, `joinedAt`; who may send to and receive from the conversation. Per-user flags stay on the device.

**`Envelope`**
- `recipientDeviceId`, `conversationId?`, `kind` (welcome, commit, application), `epoch?`, `ciphertext` (`Bytes`, ≤ 64 KB), `createdAt`, `expiresAt` (createdAt + 30 days).
- Deleted when the recipient device acks it; a scheduled job deletes expired ones.
- `@@index([recipientDeviceId, createdAt])`.

---

## 4. Phases

### Phase 0 — Authentication ✅

`User`, `Account`, `Session`; `/auth/register|login|refresh|logout|logout-all|me|providers`, Google and GitHub OAuth; httpOnly cookies, rotating refresh tokens, `OriginGuard`, rate limits; `AccessTokenGuard`, `@CurrentUser()`, `TokenService`. Sessions store the browser name but **no IP address**. See `docs/architecture.md`.

### Phase 1 — Profile and privacy settings ✅ (server)

| Endpoint | Rules |
|---|---|
| `GET /me`, `PATCH /me` | username format + unique (409), displayName 1–40, about ≤ 140 |
| `PATCH /me/presence` | enum only |
| `GET /me/privacy`, `PATCH /me/privacy` | `readReceipts`, `lastSeen`, `contactRequests` |
| `GET /users/:username` | returns only `id`, `username`, `displayName`, `avatarColor` (about and presence only to contacts); 404 if blocked either way |
| `GET /me/bootstrap` | `me` + empty lists (grows later) |

Frontend: `bootstrap`, `updateProfile`, `setPresence`, `updatePrivacy`; privacy settings read and write the API (the local store is only a cache).
Done in: `apps/api/src/users/*`, migration `profile_and_privacy`; web `lib/relay/api-client.ts`, `stores/relay-store.ts`, `settings/_components/privacy-settings.tsx`.
Until Phase 2, every looked-up user is a stranger (no bio, no presence). Real online/offline comes with sockets in Phase 5.
Nest ideas: a new `UsersModule`, `PartialType`, `P2002` → 409, a migration that renames a column.

### Phase 2 — Contacts ✅ (server)

| Endpoint | Rules |
|---|---|
| `GET /contacts` | my rows + related users (no emails) |
| `POST /contacts/requests` `{ username }` | not yourself; unknown or blocked → 404 (never reveal a block); `contactRequestsFrom = nobody` → 403; duplicate → 409; mutual request → accept |
| `POST /contacts/requests/:userId/accept` / `decline` | only an incoming request |
| `DELETE /contacts/:userId` | remove a friend or cancel my request |
| `POST /blocks/:userId`, `DELETE /blocks/:userId` | blocking also stops new conversations and envelopes from that user |

The contact graph is metadata the server knows (see the privacy model).
Nest ideas: `$transaction`, services using services.
Done in: `apps/api/src/contacts/*` (`ContactsService`, `ContactsController`, `BlocksController`), migration `contacts`; `UsersService` uses `ContactsService` for block checks, friend-only profile fields and the bootstrap. Web: contact methods in `lib/relay/api-client.ts`; until sockets exist the client emits `user.upserted` / `contact.upserted` / `contact.removed` itself after each call, so the store works the same way it will in Phase 5.
Not yet: the other side sees a change only after reloading (push comes in Phase 5); blocking does not hide conversations yet (they arrive in Phase 4).

### Phase 3 — Devices and key directory ✅ (server + web crypto)

Ciphersuite: **`MLS_256_XWING_AES256GCM_SHA512_Ed25519`** (X-Wing = X25519 + ML-KEM-768, post-quantum hybrid), via `ts-mls@1.6.4` on both sides.

| Endpoint | Rules |
|---|---|
| `POST /devices` `{ name, signaturePublicKey }` | first sign-in in a browser; max 10 active devices; links the current session to the device; a key can be registered only once (409) |
| `POST /devices/:id/attach` `{ timestamp, signature }` | signing in again on a browser that has the keys: Ed25519 signature over `relay-device-attach:<user>:<device>:<timestamp>` (≤ 2 min old) links the new session |
| `GET /devices` | my devices: name, added, last active, `current`, `keyPackageCount`, `hasLastResort` |
| `DELETE /devices/:id` | revoke: deletes its sessions and KeyPackages, keeps the row (key can't come back); revoking the current device clears the cookies |
| `POST /devices/:id/key-packages` `{ keyPackages[], lastResort? }` | only from a session of that device; ≤ 20 per request (JSON body limit), ≤ 100 in the pool; each one is **verified**: decodes as one MLS KeyPackage, right ciphersuite, credential `relay:<user>:<device>`, the device's signature key, valid signature, not expired |
| `GET /users/:userId/devices` | friends (and yourself): device ids + public signature keys, for safety numbers |
| `POST /users/:userId/key-packages/claim` | friends (and yourself); one KeyPackage per active device; one-time ones are deleted when handed out (race-safe), then the last-resort one is reused; 30/min |

Web (done): `src/lib/crypto/` — `crypto.worker.ts` (all MLS work and private keys stay in a **Web Worker**), `vault.ts` (IndexedDB, secrets encrypted with a **non-extractable** AES-GCM key), `device-keys.ts` (device signature key, KeyPackages; private halves kept for Phase 4 by KeyPackageRef), `device-setup.ts` (register / attach / top up to 50 in batches of 20 after sign-in), `safety-number.ts` (60 digits, 5200× SHA-512 like Signal). UI: **Settings → Devices** (list, key fingerprints, remove), **Verify safety number** in a friend's profile with "verified" / "changed" states (remembered in `localStorage`).
Tests: KeyPackage validator unit tests (valid, other device, other key, garbage, tampered, expired); e2e: register, upload, wrong keys, upload from another browser (403), friends-only directory, one-time claim then last-resort, attach with valid / forged / old signature, revoke.
Not yet: "contact added a device" is only visible as a changed safety number (no push until Phase 5); groups must remove a revoked device by commit in Phase 4.
### Phase 4 — Conversations and encrypted delivery ✅ (server + E2EE)

| Endpoint | Rules |
|---|---|
| `POST /conversations` `{ kind, memberIds, groupId, epoch, welcome, deviceIds }` | contacts only (not blocked); direct = one other person, one chat per pair (409 returns the existing `conversationId`); group ≤ 50 people; the Welcome is checked to be an MLS Welcome of our ciphersuite and stored once per invited device |
| `GET /conversations` | my conversations (id, kind, groupId, epoch, owner, member ids) + the users in them (no emails) |
| `GET /conversations/:id/devices` | members' active devices (`desired`) and devices in the MLS group (`inGroup`), so clients can add new and remove revoked devices |
| `POST /conversations/:id/commits` `{ epoch, commit, welcome?, added, removed }` | sender's device must be in the group; the commit must be an encrypted MLS commit **for this group and epoch**; only one commit per epoch wins (atomic update), the other gets 409 |
| `POST /conversations/:id/messages` `{ payload }` | must be an encrypted MLS application message for this group (≤ 64 KB); one envelope per other device in the group; blocked direct chats → 403; 120/min |
| `DELETE /conversations/:id/members/me` | leave a group (owner handed to the oldest member; empty group deleted); direct chats are deleted on the device only |
| `GET /envelopes`, `POST /envelopes/ack` | this device's mailbox, oldest first; ack deletes; an hourly `@Cron` job deletes envelopes older than 30 days |

Inside each MLS application message the client puts a JSON payload **signed with the sending device's key** (MLS hides which member sent a message; the receiver verifies the signature against that device's key in the group tree). Kinds: `msg`, `edit`, `del`, `react`, `read`, `meta` (group title and colour, from the owner only). Edits and deletions are accepted only from the original author.

Web (done): `src/lib/relay/conversations.ts` (`ConversationEngine`: local-first history, polling every 3 s, send/edit/delete/react/read, group creation, **device sync** before sending), `src/lib/crypto/groups.ts` (MLS in the worker: create, join from Welcome, encrypt, process, commit add/remove, state saved in the vault), `src/lib/crypto/history.ts` (encrypted local chats + messages). Pinned / muted / archived / unread are kept on the device.
Tests: e2e with a real MLS client in Node (`test/helpers/mls-client.ts`): two people exchange encrypted messages and the stored envelope contains no plaintext; one direct chat per pair; contacts only; garbage and cross-conversation messages refused; epoch race → 409 then catch-up; leaving a group. Manual interop: the browser and a Node peer chatted both ways (messages, read receipt, reaction, edit) with every signature verified, and 0 envelopes were left on the server.
Not yet: a brand-new device joins existing chats only when another member next sends or opens them; "delivered" ticks and instant delivery need Phase 5; message search/stats run on local data in Phase 6.
### Phase 5 — Realtime push and presence ✅ (server + web)

- **Gateway** (`src/realtime/realtime.gateway.ts`, path `/api/v1/socket`): on connect it checks the `Origin` (cross-site WebSocket hijacking), the `relay_access` cookie (`TokenService`) and that the session still exists; the socket joins `user:<id>`, `device:<id>` and `session:<id>`. Logout closes that session's sockets, logout-all the user's, revoking a device its sockets.
- **Pushes carry no content** (`RealtimeService`): `envelopes` (to recipient devices: fetch your mailbox now), `conversations` (created / someone left), `contact` (each side gets its own view, never an email), `user` (a friend's profile), `me` (my profile on my other devices), `presence`.
- **Presence** (`PresenceService`, `PresenceNotifier`): each socket is a timestamped entry in a Valkey sorted set per user, refreshed every 30 s; entries older than 90 s don't count, so a crashed instance can't leave someone "online" forever. Only friends get presence; `invisible` = offline; `lastSeenAt` is written on the last disconnect and hidden when the owner chose "nobody". Without `REDIS_URL` presence is in memory (one instance).
- **Several instances**: `RelayIoAdapter` uses the Socket.IO Redis adapter when `REDIS_URL` is set, with the same CORS rules as HTTP.
- **Typing** is an encrypted MLS message sent over the socket, relayed only to the other devices in that conversation's group, never stored, max one per second per socket.
- **Delivered ticks** need no server data: the receiving device sends an encrypted `recv` receipt; the sender shows ✓✓ once every other member's device received the message.
- Web: `src/lib/relay/socket.ts` (connect with cookies, refresh + reconnect on `unauthorized`), push handlers in `api-client.ts`, typing and receipts in `conversations.ts`, composer calls `setTyping`. Polling stays as a 15 s fallback.
- Tests: e2e with real sockets — refused without a session or from a foreign Origin; contact request pushed without email; friends see online → offline with last seen; envelope push wakes the device; typing relayed to the conversation only (a stranger can't inject, nothing stored); logout closes the socket. Manual: browser ↔ Node peer — push-driven delivery in milliseconds, typing both ways, delivered then read ticks, automatic reconnect after an API restart.
- Bug found and fixed while testing: the global `OriginGuard` also ran for WebSocket messages and crashed on them; it now only checks HTTP requests (sockets are checked at the handshake).
- Nest ideas: gateways and `@SubscribeMessage`, a custom `IoAdapter`, `@Global()` modules, Redis sorted sets, heartbeats.

### Phase 6 — Client-only features ✅ (web + one endpoint)

No message data on the server. Everything runs over this device's encrypted history:
- **Search**: the chat list searches chat names **and every local message**, with the match highlighted (`chat-list.tsx`).
- **Dashboard stats, unread counts, pinned / muted / archived**: computed from local data (already true since Phase 4).
- **Export**: `GET /me/export` returns everything the server stores about me (profile with my email, privacy, contacts, linked sign-ins, devices, sessions with browser names, conversation ids) — no messages, no other people's emails, 5/min. The web app adds this device's history and settings to the same JSON file.
- **Disappearing messages**: a chat setting (off, 1 hour, 1 day, 1 week) sent as an encrypted `timer` message (in groups only the owner may change it). Each message then carries `ttl`; every device computes `expiresAt` and a sweep every 30 s deletes expired messages locally (`message.removed` event). Messages show a timer icon. The server never knows a chat has a timer; undelivered envelopes still expire after 30 days.
- Tests: e2e for the export (own data, no messages, no secret hashes). Manual browser ↔ Node peer: search found a word that was only inside the peer's reply; the timer reached the peer encrypted; a message with `ttl` was removed by the sweep; the export had no messages and no other emails.
- Limits: a sender can backdate `at` (the receiver uses the earlier of the sender's and the server's time), so a disappearing message can vanish early but never live longer. A device that is offline deletes its copies the next time it opens.

### Phase 7 — Hardening and production ✅ (except the parts only the owner can do)

Done:
- **Rate limits**: sign-in/register/refresh 10/min, contact requests 20/min, key claims and uploads 30/min, messages 120/min, commits 60/min, export 5/min, typing 1/s per socket (per IP; disabled under `NODE_ENV=test`).
- **Size limits & padding**: JSON body 1 MB, message envelopes 64 KB, handshakes 512 KB; every encrypted payload is padded to a size bucket (256 B, 512 B, 1 KB…) so the server learns only the bucket.
- **Signature binding**: the device signature inside each message now covers the MLS group id, so a signed message can't be replayed into another conversation (found in the internal review).
- **API headers & logs**: helmet (HSTS, nosniff, frame denial…), `Cache-Control: no-store`, no `X-Powered-By`; one log line per request with a request id (also sent as `X-Request-Id`) — never IPs, query strings, headers or bodies. Swagger is disabled in production.
- **Web**: Content-Security-Policy (only this site and the API, no third-party anything, `frame-ancestors 'none'`, workers only from this site), SRI on script files, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, restrictive `Permissions-Policy`. Inline scripts still need `'unsafe-inline'` (see `docs/security-review.md`).
- **Production fixes found by testing**: `ts-mls` imports `@noble/hashes` without declaring it → the Docker image crashed at start; fixed with `packageExtensions` in `pnpm-workspace.yaml`. First-sign-up sessions got no pushes (socket connected before the device existed) → the socket reconnects after device setup.
- **CI**: a second job runs `prisma migrate deploy` and all e2e tests against PostgreSQL 18 and Valkey service containers.
- **Docker**: the API image builds and starts in production mode (health, readiness, socket, headers checked).
- **Internal security review**: `docs/security-review.md` (fixed findings, known limitations, checklist for the external reviewer).

Left for the owner (needs accounts, money or people):
- **Independent security review** of the MLS integration before real users.
- **Deploy**: API on Railway (Docker, run `prisma:deploy` as the release step), web on Vercel, one parent domain with `COOKIE_DOMAIN`, managed PostgreSQL and Valkey — see `docs/deployment.md`. Nothing has been deployed.
- Optional load test (e.g. k6) of sending and socket fan-out.

---

## 5. Later 🔜

- Sealed sender (server does not learn who sent an envelope), encrypted profiles, key transparency.
- Device linking with **history transfer** from an old device (device-to-device, encrypted).
- Opt-in encrypted backup (a key only the user knows); never on by default.
- Encrypted attachments (encrypt on device, upload an opaque blob, send its key inside the message).
- Push notifications without content (web push only wakes the app).
- Email verification, password reset, change email, delete account.
- Group admin inside MLS: rename, add and remove members, transfer ownership.

---

## 6. Frontend changes this implies

- `RelayClient` and `relay-store` become **local-first**: the store reads history from IndexedDB, message ids are made on the device, `bootstrap` returns only account, contacts, conversations and devices.
- A crypto layer (`src/lib/crypto/`, Web Worker + `ts-mls`) sits between the store and `apiFetch`.
- New screens: your devices, safety numbers, key-change warnings, "history only on this device", device revoked → sign out.
- The mock-era assumptions to remove: server unread counts, server-side edit/delete checks, server message pagination.

## 7. Order and effort

| Phase | Depends on | Rough effort while learning |
|---|---|---|
| 1 Profile | 0 | 1–2 days |
| 2 Contacts | 1 | 2–3 days |
| 3 Devices & keys | 2 | 4–6 days |
| 4 Conversations & delivery | 3 | 6–10 days |
| 5 Realtime & presence | 4 | 3–5 days |
| 6 Client-only features | 4 | 3–5 days |
| 7 Hardening | 5 | 3–5 days |

### Checklist for every phase

- [ ] Nothing new stores plaintext, history, IPs or another user's email ([privacy model](docs/privacy-model.md))
- [ ] Prisma migration created with `prisma migrate dev`
- [ ] DTOs validate every field (size limits for binary data) and have `@ApiProperty()`
- [ ] Every route has `AccessTokenGuard`; services check ownership / membership
- [ ] Unit tests + e2e tests with two users are green
- [ ] The phase's `ApiRelayClient` methods work in two browsers
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` pass; docs and `.env.example` updated
- [ ] Rows of this phase marked ✅ in this file
