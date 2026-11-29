// Device keys and KeyPackages. Runs ONLY inside the crypto worker: private keys never
// enter the page's main thread and never leave this browser.
import { defaultCapabilities, encodeMlsMessage, generateKeyPackageWithKey, type PrivateKeyPackage } from "ts-mls"
import { makeKeyPackageRef } from "ts-mls/keyPackage.js"
import { toBase64url } from "./encoding"
import { attachMessage, credentialIdentity, KEY_PACKAGE_LIFETIME_DAYS, suite } from "./mls"
import { removePrefix, sealedGet, sealedSet } from "./vault"

interface StoredDevice {
  deviceId: string | null // null until the API registered it
  publicKey: Uint8Array
  signKey: Uint8Array
}

/** What Phase 4 needs to join a conversation from a Welcome that names this KeyPackage. */
export interface StoredKeyPackage {
  keyPackage: Uint8Array // encoded MLS message
  privatePackage: PrivateKeyPackage
  lastResort: boolean // kept after use; one-time ones are deleted once used
}

const deviceName = (userId: string) => `device:${userId}`
export const keyPackageName = (userId: string, ref: string) => `kp:${userId}:${ref}`

export async function getDevice(userId: string) {
  const device = await sealedGet<StoredDevice>(deviceName(userId))
  return device ? { deviceId: device.deviceId, publicKey: toBase64url(device.publicKey) } : null
}

/** New signature key pair for this browser (the device's long-term MLS identity). */
export async function createDevice(userId: string): Promise<string> {
  await forget(userId)
  const { publicKey, signKey } = await (await suite()).signature.keygen()
  await sealedSet(deviceName(userId), { deviceId: null, publicKey, signKey } satisfies StoredDevice)
  return toBase64url(publicKey)
}

export async function setDeviceId(userId: string, deviceId: string) {
  const device = await requireDevice(userId)
  await sealedSet(deviceName(userId), { ...device, deviceId })
}

export async function signAttach(userId: string, timestamp: number): Promise<string> {
  const device = await requireDevice(userId)
  if (!device.deviceId) throw new Error("Device is not registered")
  const message = new TextEncoder().encode(attachMessage(userId, device.deviceId, timestamp))
  return toBase64url(await (await suite()).signature.sign(device.signKey, message))
}

/** Makes KeyPackages; keeps their private halves here, returns the public halves to upload. */
export async function makeKeyPackages(userId: string, count: number, withLastResort: boolean) {
  const device = await requireDevice(userId)
  if (!device.deviceId) throw new Error("Device is not registered")
  const impl = await suite()
  const now = BigInt(Math.floor(Date.now() / 1000))
  const day = BigInt(86_400)
  const lifetime = { notBefore: now - day, notAfter: now + BigInt(KEY_PACKAGE_LIFETIME_DAYS) * day }
  const credential = { credentialType: "basic" as const, identity: new TextEncoder().encode(credentialIdentity(userId, device.deviceId)) }

  const make = async (lastResort: boolean) => {
    const { publicPackage, privatePackage } = await generateKeyPackageWithKey(
      credential,
      defaultCapabilities(),
      lifetime,
      [],
      { publicKey: device.publicKey, signKey: device.signKey },
      impl,
    )
    const encoded = encodeMlsMessage({ keyPackage: publicPackage, wireformat: "mls_key_package", version: "mls10" })
    const ref = toBase64url(await makeKeyPackageRef(publicPackage, impl.hash))
    await sealedSet(keyPackageName(userId, ref), { keyPackage: encoded, privatePackage, lastResort } satisfies StoredKeyPackage)
    return toBase64url(encoded)
  }

  const keyPackages: string[] = []
  for (let i = 0; i < count; i++) keyPackages.push(await make(false))
  return { keyPackages, lastResort: withLastResort ? await make(true) : undefined }
}

/** Deletes this user's keys, groups and history from this browser (device removed). */
export async function forget(userId: string) {
  for (const prefix of [deviceName(userId), `kp:${userId}:`, `group:${userId}:`, `pending:${userId}:`, `msgs:${userId}:`, `chats:${userId}`]) {
    await removePrefix(prefix)
  }
}

export async function requireDevice(userId: string) {
  const device = await sealedGet<StoredDevice>(deviceName(userId))
  if (!device) throw new Error("No device keys in this browser")
  return device
}
