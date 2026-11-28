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
| `bootstrap` | server + client | `GET /me/bootstrap`: me, privacy, contacts, related users, conversations, my devices. History comes from local storage | 1 ✅, 2 ✅ → 4 | ⏳ |
| `subscribe` | server | Socket.IO: "envelopes waiting", presence, contact and conversation changes | 5 | ⏳ |
| `sendMessage` | E2EE | encrypt locally → `POST /conversations/:id/messages` (fan-out to every member device) | 4 | ⏳ |
| `editMessage` | E2EE | encrypted "edit" control message; only the author's devices accept it | 4 | ⏳ |
| `deleteMessage` | E2EE | encrypted "delete" control message; each device removes its copy | 4 | ⏳ |
| `toggleReaction` | E2EE | encrypted "reaction" control message | 4 | ⏳ |
| `markRead` | E2EE + client | local unread reset; encrypted read receipt only if both users enabled read receipts | 4 | ⏳ |
| `setTyping` | E2EE | ephemeral encrypted signal over the socket, never stored | 5 | ⏳ |
| `openDirectChat` | server + E2EE | `POST /conversations/direct` (idempotent) + MLS group creation with Welcome envelopes | 4 | ⏳ |
| `createGroup` | server + E2EE | `POST /conversations/groups` + MLS group creation with Welcome envelopes | 4 | ⏳ |
| `updateChatFlags` | client | pinned / muted / archived are stored on the device | 6 | ⏳ |
| `markUnread` | client | stored on the device | 6 | ⏳ |
| `leaveOrDeleteChat` | server + E2EE | group: MLS commit removing my devices + `DELETE /conversations/:id/members/me`; direct: hide locally | 4 | ⏳ |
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
| `message.created` | the client, after decrypting a new message envelope | 4 (polling) → 5 (push) | ⏳ |
| `message.updated` | the client, after decrypting an edit / delete / reaction | 4 → 5 | ⏳ |
| `message.status` | sent = API accepted; delivered = recipient devices acked the envelope (server event); read = decrypted read receipt | 4 → 5 | ⏳ |
| `chat.upserted` | server event (conversation created, member joined/left) + local changes | 5 | ⏳ |
| `chat.removed` | server event (removed from conversation) or local hide | 5 | ⏳ |
| `typing` | the client, after decrypting an ephemeral typing signal | 5 | ⏳ |
| `presence` | server event (online/away/dnd/offline, filtered by privacy) | 5 | ⏳ |
| `user.upserted` | server event (a contact changed their profile) | 5 | ⏳ |
| `contact.upserted` | server event (request, accept, block) | 5 | ⏳ |
| `contact.removed` | server event (remove, cancel, decline, unblock) | 5 | ⏳ |
| `me.updated` | server event (my profile/presence/privacy changed on another device) | 5 | ⏳ |

### UI features outside the client interface

| UI feature | Where in `apps/web` | Runs | Phase |
|---|---|---|---|
| Sign up, sign in, sign out, Google, GitHub | `(auth)/*`, `stores/auth-store.ts` | server | ✅ 0 |
| Privacy: who sees last seen, who may send requests | `settings/privacy` | server | ✅ 1 |
| Find a user by username | `add-contact-dialog.tsx` | server (no email in the result; blocked users look unknown) | ✅ 1–2 |
| Group info: members, owner | `chat-info-sheet.tsx` | server (membership) + client (names) | 4 |
| Message history, older messages | `message-list.tsx` | client (IndexedDB) | 4 |
| Search "chats and messages" | `chat-list.tsx` | client | 6 |
| Dashboard weekly activity | `dashboard/weekly-activity.tsx` | client | 6 |
| Export my data | `settings/account` | client (local history) + `GET /me/export` (account data only) | 6 |
| Desktop notifications | `notification-bridge.tsx` | client (from decrypted messages) | 5 |
| Device list, safety numbers, "new device" warnings | **new UI needed** | server (devices) + client (fingerprints) | 3 |
| "History is stored only on this device" notice | **new UI needed** | client | 4 |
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

**`Device`**
- `userId`, `name` (from the browser, e.g. "Firefox on Linux"), `credential` (`Bytes`, MLS public credential / signature key), `createdAt`, `lastSeenAt`, `revokedAt?`.
- A `Session` row points to the device it signed in on (`deviceId`), so revoking a device signs it out.

**`KeyPackage`**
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

### Phase 3 — Devices and key directory ⏳ (server + web crypto)

| Endpoint | Rules |
|---|---|
| `POST /devices` `{ name, credential, keyPackages[], lastResort }` | called on the first sign-in in a browser; links the current session to the device |
| `GET /devices` | my devices (for the "your devices" list) |
| `DELETE /devices/:id` | revoke: deletes its sessions, KeyPackages and queued envelopes; my other devices must remove it from groups (commit) |
| `POST /devices/me/key-packages` `{ keyPackages[] }` | top up the pool (keep ~50; max 100) |
| `GET /users/:userId/devices` | contacts only: device ids + credentials (for safety numbers) |
| `POST /users/:userId/key-packages/claim` | contacts or conversation members only; returns one KeyPackage per active device and deletes it (last-resort is kept); rate-limited |

Web: add `ts-mls` (pinned), run it in a **Web Worker**, keep keys in **IndexedDB**; register the device after sign-in; "your devices" page; safety-number screen; warning when a contact's device list changes.
Nest ideas: binary data (`Bytes`, base64url DTOs), ownership checks, rate limits per route, one-time resources (claim = delete in a transaction).

### Phase 4 — Conversations and encrypted delivery ⏳ (server + E2EE)

| Endpoint | Rules |
|---|---|
| `POST /conversations/direct` `{ userId, groupId, welcome[] }` | friends only, not blocked; idempotent by `directKey`; stores Welcome envelopes for every invited device |
| `POST /conversations/groups` `{ groupId, memberIds, welcome[] }` | 2–50 members, all my friends |
| `GET /conversations` | my conversations: id, kind, groupId, epoch, members |
| `POST /conversations/:id/commits` `{ epoch, commit, welcome[]? }` | member only; **accepted only if `epoch` = current epoch** (then epoch + 1), otherwise 409 → client fetches pending commits and retries; fan-out to all member devices |
| `POST /conversations/:id/messages` `{ epoch, ciphertext, clientId }` | member only; ciphertext ≤ 64 KB; one envelope per member device except the sender; same `clientId` twice → stored once |
| `DELETE /conversations/:id/members/me` | after my leave commit; group with no members is deleted |
| `GET /envelopes?after=` | my device's queue, oldest first, max 100 |
| `POST /envelopes/ack` `{ ids[] }` | delete them; tell senders "delivered" (Phase 5 push) |
| scheduled job | delete envelopes past `expiresAt` (`@nestjs/schedule`) |

Web: **local-first store** — history in IndexedDB, client-generated message ids, an outbox that retries, polling `GET /envelopes` every few seconds until Phase 5. Edits, deletions, reactions and read receipts are encrypted control messages; the receiving client validates them (e.g. only the author may edit). Show "history only on this device".
Nest ideas: optimistic concurrency (epoch check), fan-out in a transaction, idempotency keys, scheduled jobs, e2e tests with two users and two devices each.

### Phase 5 — Realtime push and presence ⏳ (server)

- Socket.IO gateway (`@nestjs/websockets`, `@nestjs/platform-socket.io`); auth from the `relay_access` cookie with `TokenService` + session check; room `device:<id>` and `user:<id>`.
- Valkey adapter (`@socket.io/redis-adapter`) so several API instances share rooms.
- Server events: `envelopes.available` (the client then fetches and acks), `delivered` (to the sender's devices), presence, contact / conversation / profile changes → mapped to the `RelayEvent`s in the table above.
- Ephemeral relay: `typing` carries an **encrypted** blob, forwarded to the other members' devices and never stored; rate-limited.
- Presence: socket count per user in Valkey; `invisible` shows offline; `lastSeenAt` on last disconnect; sent only to people allowed by `lastSeenVisibility`.
- Web: implement `subscribe()` and `setTyping()`, reconnect → refetch envelopes; notifications from decrypted messages.
- Nest ideas: gateways, WebSocket auth, rooms, Redis pub/sub, `@nestjs/event-emitter`.

### Phase 6 — Client-only features ⏳ (web)

No new server data. Over the local IndexedDB history: search, dashboard weekly stats, unread counts, pinned/muted/archived flags, export of local messages (merged with `GET /me/export`, which returns account data only), **disappearing messages** (timer inside the encrypted message; envelopes still expire on the server).

### Phase 7 — Hardening and production ⏳

- Rate limits on messages, commits, key claims, typing and contact requests; envelope size limits and **padding** to size buckets.
- Web: strict CSP, Subresource Integrity, no third-party scripts or fonts at runtime.
- Logs: request ids only; never IPs, ciphertext, keys or tokens; short retention.
- CI: e2e job with a PostgreSQL service container; `prisma migrate deploy` in deploy.
- **Independent security review** of the MLS integration before real users.
- Deploy: API on Railway (Docker), web on Vercel, one parent domain (`COOKIE_DOMAIN`), managed Valkey. See `docs/deployment.md`.

---

## 5. Later 🔜

- Sealed sender (server does not learn who sent an envelope), encrypted profiles, key transparency.
- Device linking with **history transfer** from an old device (device-to-device, encrypted).
- Opt-in encrypted backup (a key only the user knows); never on by default.
- Post-quantum MLS ciphersuite when `ts-mls` supports it.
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
