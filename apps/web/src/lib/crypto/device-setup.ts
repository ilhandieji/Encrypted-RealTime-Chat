"use client"

import { apiFetch } from "@/lib/api"
import { cryptoCall } from "./crypto-client"

export interface OwnDevice {
  id: string
  name: string
  signaturePublicKey: string
  createdAt: string
  lastSeenAt: string
  current: boolean
  keyPackageCount: number
  hasLastResort: boolean
}

// Keep 20–50 one-time KeyPackages on the server so friends can add this device.
const LOW_WATER = 20
const TARGET = 50
const BATCH = 20

/** "Firefox on Linux" — shown in your device list. Never sent to other users. */
export function deviceName(userAgent = navigator.userAgent) {
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Firefox\//.test(userAgent) ? "Firefox" : /Chrome\//.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : "Browser"
  const os = /Android/.test(userAgent) ? "Android" : /iPhone|iPad/.test(userAgent) ? "iOS" : /Windows/.test(userAgent) ? "Windows" : /Mac OS/.test(userAgent) ? "macOS" : /Linux/.test(userAgent) ? "Linux" : "unknown OS"
  return `${browser} on ${os}`
}

/**
 * Makes sure this browser is a registered E2EE device for `userId`:
 * 1. no keys here (or the device was revoked) → create keys and register them,
 * 2. keys here but this is a new session (signed in again) → prove we hold the key (attach),
 * 3. top up the KeyPackage pool.
 * Returns the device id.
 */
export async function ensureDevice(userId: string): Promise<string> {
  let local = await cryptoCall("getDevice", userId)
  const devices = await apiFetch<OwnDevice[]>("/devices")
  let device = local?.deviceId ? devices.find((d) => d.id === local!.deviceId) : undefined

  if (local?.deviceId && !device) local = null // revoked elsewhere: start over

  if (!device) {
    const signaturePublicKey = await cryptoCall("createDevice", userId)
    const created = await apiFetch<OwnDevice>("/devices", { method: "POST", json: { name: deviceName(), signaturePublicKey } })
    await cryptoCall("setDeviceId", userId, created.id)
    device = { ...created, current: true, keyPackageCount: 0, hasLastResort: false }
  } else if (!device.current) {
    const timestamp = Date.now()
    const signature = await cryptoCall("signAttach", userId, timestamp)
    await apiFetch(`/devices/${device.id}/attach`, { method: "POST", json: { timestamp, signature } })
  }

  if (device.keyPackageCount < LOW_WATER || !device.hasLastResort) {
    // In batches: the API accepts at most 20 per request (JSON body size limit).
    let missing = Math.max(0, TARGET - device.keyPackageCount)
    let needLastResort = !device.hasLastResort
    while (missing > 0 || needLastResort) {
      const count = Math.min(BATCH, missing)
      const { keyPackages, lastResort } = await cryptoCall("makeKeyPackages", userId, count, needLastResort)
      await apiFetch(`/devices/${device.id}/key-packages`, { method: "POST", json: { keyPackages, lastResort } })
      missing -= count
      needLastResort = false
    }
  }
  return device.id
}
