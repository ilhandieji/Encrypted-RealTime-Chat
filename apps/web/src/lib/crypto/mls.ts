import { type CiphersuiteImpl, getCiphersuiteFromName, getCiphersuiteImpl } from "ts-mls"

// Must match apps/api/src/devices/devices.constants.ts.
// X-Wing = X25519 + ML-KEM-768: a hybrid that stays secure against future quantum computers.
export const CIPHERSUITE = "MLS_256_XWING_AES256GCM_SHA512_Ed25519"

/** The identity in a device's MLS credential: "relay:<userId>:<deviceId>". */
export const credentialIdentity = (userId: string, deviceId: string) => `relay:${userId}:${deviceId}`

/** Signed to attach a new session to an existing device (see the API's /devices/:id/attach). */
export const attachMessage = (userId: string, deviceId: string, timestamp: number) =>
  `relay-device-attach:${userId}:${deviceId}:${timestamp}`

export const KEY_PACKAGE_LIFETIME_DAYS = 90

let impl: Promise<CiphersuiteImpl> | undefined
export const suite = () => (impl ??= getCiphersuiteImpl(getCiphersuiteFromName(CIPHERSUITE)))
