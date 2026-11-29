# Security review notes

An internal review done while building Phase 7. It is **not** a replacement for an independent audit: before Relay has real users, someone outside the project must review the MLS integration (`apps/web/src/lib/crypto/`, `apps/web/src/lib/relay/conversations.ts`) and the delivery service (`apps/api/src/conversations/`, `apps/api/src/devices/`). This page tells that reviewer where to look.

## Fixed during the review

| Finding | Fix |
|---|---|
| The device signature inside each encrypted message covered only the payload. A member of two conversations with you could copy your signed message from one conversation into the other and it would show as written by you. | The signature now covers `relay-msg-v1 \n <MLS group id> \n <payload>` (`groups.ts`, `signedBytes`). Tested: a payload signed for another group is rejected and dropped. |
| Message length was visible from the ciphertext size. | Every payload is padded to a size bucket (256 B, 512 B, 1 KB…). Tested: "hi", a 132-character message and receipts all produce 658-byte ciphertexts. |
| The global `OriginGuard` also ran on WebSocket messages and crashed on them. | It only checks HTTP; sockets are checked once at the handshake. Covered by an e2e test. |
| Presence could stay "online" forever after an API crash (socket ids never removed). | Sorted sets with a 30 s heartbeat; entries older than 90 s are ignored. |
| On the first sign-up the socket connected before the device existed, so that session got no pushes. | After device setup the socket reconnects and joins the device room; no mailbox polling before the device exists. |

## Known limitations (documented, not fixed)

1. **Web E2EE trust.** The JavaScript that encrypts is served by our server on every visit; a compromised server could serve changed code. Mitigations in place: no third-party scripts, CSP, SRI on the initial script files. Remaining gaps: inline scripts need `'unsafe-inline'` (Next.js writes page data inline in prerendered pages; nonces would need fully dynamic rendering), and SRI only covers the scripts in the initial HTML (6 of ~30 on a chat page), not chunks loaded later. Long-term answer: a native or extension-verified client, or a nonce-based CSP with dynamic rendering.
2. **The server is the key directory.** It could hand out a KeyPackage for a device it invented ("ghost device"). Defence today: safety numbers and the "safety number changed" warning when you open a friend's profile. Not yet: a push alert when a contact's devices change, and key transparency.
3. **`ts-mls` is not independently audited** (stated by the library itself). Pinned to `1.6.4`.
4. **Replays inside one conversation.** A member could re-send an old signed control message (e.g. a reaction toggle) in the same conversation. Messages are de-duplicated by id; control messages are not. Fix idea: a per-sender counter or nonce in the signed payload.
5. **Sender clocks.** The receiver uses the earlier of the sender's and the server's time, so a sender can backdate a message (it can appear older, or disappear early), never postdate it.
6. **Metadata.** The server knows who talks to whom, when, and the size bucket of each envelope; it knows contacts and group membership. Sealed sender and encrypted profiles are listed as later work.
7. **New devices** join existing chats only when another member next sends or opens that chat.
8. **Rate limits are per IP** (in memory per API instance). Behind a proxy the API trusts one hop (`trust proxy`) in production.

## What is protected

- Message content, edits, reactions, read/delivery receipts, typing signals, group titles and disappearing-message timers: end-to-end encrypted (MLS, X-Wing post-quantum hybrid KEM) and signed by the sending device.
- Server storage: no plaintext, no history; envelopes deleted on ack (max 30 days); no IP addresses; passwords scrypt-hashed; refresh tokens SHA-256-hashed with rotation and theft detection.
- Browser: tokens in httpOnly `SameSite=Lax` cookies; private keys and history in IndexedDB encrypted with a non-extractable AES-GCM key; MLS work in a Web Worker.
- API: `OriginGuard` (CSRF), Origin check on sockets, CORS allow-list, helmet headers, `Cache-Control: no-store`, request ids in logs without IPs, query strings, headers or bodies; rate limits on sign-in, contact requests, key claims, messages, commits and exports; KeyPackages and MLS messages are structurally verified before they are stored.

## Checklist for the external reviewer

- [ ] `groups.ts`: group creation, Welcome handling (`mlsJoin` picks the KeyPackage by ref; one-time keys deleted after use), commit staging (`mlsPrepareCommit` / `mlsFinishCommit`), sender-signature verification.
- [ ] `conversations.ts`: what is trusted from a decrypted payload (author checks for edit/delete, owner check for group meta and timers), device sync (adds/removes devices).
- [ ] `vault.ts`: AES-GCM key handling, IV generation.
- [ ] `devices.service.ts` / `key-package-validator.ts`: KeyPackage binding to the uploading device, one-time claim race.
- [ ] `conversations.service.ts`: epoch ordering, membership checks, fan-out only to group devices.
- [ ] `auth/*`: cookie flags, refresh rotation, OAuth `state` + PKCE, open-redirect protection.
