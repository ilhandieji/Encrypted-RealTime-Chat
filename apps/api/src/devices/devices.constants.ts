// The MLS ciphersuite every Relay device uses: X-Wing (X25519 + ML-KEM-768, a hybrid
// that stays secure even against future quantum computers), AES-256-GCM, Ed25519.
// The web app (apps/web/src/lib/crypto/mls.ts) must use the same one.
export const CIPHERSUITE = 'MLS_256_XWING_AES256GCM_SHA512_Ed25519';

export const MAX_DEVICES_PER_USER = 10;
export const MAX_KEY_PACKAGES_PER_DEVICE = 100;
// 20 × ~3.6 KB of base64 stays under the 100 KB JSON body limit.
export const MAX_KEY_PACKAGES_PER_UPLOAD = 20;
export const MAX_KEY_PACKAGE_BYTES = 16 * 1024; // a real one is about 2.7 KB

// The identity inside a device's MLS credential. Others check it to know which
// user and device a member of a conversation is.
// Signed by a device to attach a new session to it (after signing in again).
export const attachMessage = (
  userId: string,
  deviceId: string,
  timestamp: number,
) => `relay-device-attach:${userId}:${deviceId}:${timestamp}`;
export const ATTACH_MAX_AGE_MS = 2 * 60 * 1000;

export const credentialIdentity = (userId: string, deviceId: string) =>
  `relay:${userId}:${deviceId}`;
