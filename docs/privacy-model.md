# Privacy model

Relay is **privacy-first**, in the spirit of Signal. This page is the reference for every design decision. If a feature conflicts with it, the feature is redesigned (usually moved to the client) or dropped.

## 1. Principles

1. **End-to-end encryption.** Message content is encrypted on the sender's device and decrypted only on the recipients' devices. The server never receives plaintext and never holds a key that could decrypt it.
2. **No server history, no backups.** The server keeps an encrypted envelope only until every recipient device has fetched it, then deletes it. Undelivered envelopes expire after 30 days. Chat history exists only on the user's devices.
3. **Data minimization.** The server stores what it needs to route messages and nothing more. No IP addresses, no analytics, no third-party trackers, short log retention, no message content or ciphertext in logs.
4. **Emails are private.** An email address is used only to sign in. The API returns it only to its owner (`/auth/me`, `/me`). Other users see a username, display name and avatar color.
5. **Use proven cryptography, never our own.** The protocol is **MLS** (Messaging Layer Security, RFC 9420) through the `ts-mls` library. Relay code never invents ciphers, key exchanges or ratchets.

## 2. Encryption design (MLS)

- Ciphersuite **`MLS_256_XWING_AES256GCM_SHA512_Ed25519`**: X-Wing (X25519 + ML-KEM-768) key exchange, so recorded traffic stays safe even against future quantum computers; AES-256-GCM; Ed25519 signatures.
- Every **device** (each browser you sign in on) has its own MLS credential and keys. Private keys never leave the device: they live in a Web Worker and in IndexedDB, encrypted with a non-extractable WebCrypto key.
- The server verifies every uploaded KeyPackage (signature, ciphersuite, that it names the uploading device and uses its registered key) without being able to read anything.
- Every conversation — direct or group — is an **MLS group** whose members are devices. A direct chat between two users is a group of all their devices.
- MLS gives **forward secrecy** (old messages stay safe if a key leaks later) and **post-compromise security** (the group heals after a compromised device is removed or updates its keys).
- The server plays two MLS roles:
  - **Directory (authentication service):** stores each device's public credential and a pool of **KeyPackages** (one-time public keys used to add that device to a group).
  - **Delivery service:** orders handshake messages (one commit per epoch wins), and fans out encrypted envelopes to every member device.
- Edits, deletions, reactions, read receipts and typing signals are **encrypted MLS application messages** too. The server only sees an envelope.
- Each payload is **padded to a size bucket** (256 B, 512 B, 1 KB…) before encryption, so ciphertext sizes reveal only the bucket, not the message length.
- Each payload inside an MLS message is also **signed by the sending device** (the signature covers the conversation's MLS group id, so it can't be replayed into another chat), so receivers know which device of which member sent it (MLS alone authenticates "a member" but the library does not say which one). Only the author's devices may edit or delete a message.
- The server still checks the outside of every MLS message (type, group, epoch), so it can reject garbage or a message copied into another conversation without being able to read it.
- **New device = new keys, no history.** Signing in on a new browser registers a new device. It receives messages from that moment on. Old history stays on the old device.
- **Safety numbers.** Users can compare a fingerprint of each other's devices (in person or over another channel). The app warns when a contact adds a new device or keys change.

## 3. What the server stores

| Stored | Why | Retention |
|---|---|---|
| Email, password hash (scrypt), OAuth account ids | Sign in | Until the account is deleted |
| Username, display name, about, avatar color, presence preference, privacy settings | Others find and recognize you | Until changed |
| Sessions (hashed refresh token, browser name) | Stay signed in, sign out everywhere | 30 days after last use |
| Devices, public credentials, KeyPackages | Add your devices to conversations | Until the device is revoked |
| Contacts (friend, request, blocked) | Requests and permission to start chats | Until removed |
| Conversations: id, kind, member users, MLS epoch | Route envelopes and order commits | While the conversation has members |
| Encrypted envelopes (ciphertext + recipient device) | Store-and-forward | Deleted on ack, at most 30 days |

| Never stored | |
|---|---|
| Message text, reactions, edits, attachments in plaintext | Encrypted on the device |
| Message history after delivery | Lives only on devices |
| Private keys | Never leave the device |
| IP addresses | Used in memory for rate limiting only |
| Read state, unread counts, pinned/muted/archived flags | Kept on the device |

## 4. Metadata the server still sees

E2EE hides **what** is said, not everything about **who** and **when**. The server knows: who is whose contact, who is in which conversation, when envelopes are sent and fetched, their sizes, and presence (when someone is online, within their privacy settings).
Later mitigations: padding envelopes to fixed size buckets, *sealed sender* (the server does not learn the sender of an envelope), encrypted profiles.

## 5. Threat model

| We protect against | How |
|---|---|
| Database leak | No plaintext, no history; refresh tokens and passwords hashed |
| A curious server operator reading messages | E2EE; server has no keys |
| Network attacker | HTTPS + E2EE |
| Stolen refresh token | Rotation with reuse detection signs the user out everywhere |
| XSS stealing session tokens | httpOnly cookies; strict CSP |
| A contact's device being compromised later | MLS forward secrecy + post-compromise security after removal/update |

| We cannot fully protect against | Notes |
|---|---|
| **A malicious or hacked server sending changed JavaScript** | The known limit of E2EE in a web app: the code that does the encryption is downloaded from the server on each visit. Mitigations: strict CSP, Subresource Integrity, no third-party scripts, reproducible builds; a native or extension-verified client later. Signal has no web client for this reason. |
| A compromised or unlocked device | It can read its own local history |
| Metadata analysis | See section 4 |
| Losing a device | History on it is gone (by design, no backups) |

## 6. Rules for the web app

- Keys and history live in **IndexedDB**; use non-extractable WebCrypto keys where the library allows. Run crypto in a **Web Worker**.
- Show clearly: "Your history is stored only on this device. Clearing site data deletes it."
- No analytics, no external fonts or scripts at runtime, strict Content-Security-Policy.
- Search, dashboard statistics, data export of messages and unread counts are computed **on the device**.
- Disappearing messages are enforced by every device (the timer is inside the encrypted messages). A recipient could still copy a message before it disappears — no messenger can prevent that.
- "Export my data" combines `GET /me/export` (everything the server stores about you) with this device's history.

## 7. Library status

`ts-mls` is an actively maintained TypeScript implementation of RFC 9420, but it is young and, to our knowledge, not independently audited. Before Relay has real users, the crypto integration needs an independent security review. Pin its version and read its changelog on every upgrade.
