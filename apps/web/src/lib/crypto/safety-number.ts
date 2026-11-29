"use client"

import { fromBase64url } from "./encoding"

// A safety number lets two people check, in person or over another channel, that the
// keys their apps use really belong to each other (no one in the middle). Same idea as
// Signal: each side gets 30 digits from a slow hash of its user id + device keys; the
// two halves are sorted, so both people see the same 60 digits.

const ITERATIONS = 5200
const VERSION = new TextEncoder().encode("relay-safety-v1")

async function half(userId: string, deviceKeys: string[]): Promise<string> {
  const keys = [...deviceKeys].sort().map(fromBase64url)
  const parts = [VERSION, new TextEncoder().encode(userId), ...keys]
  let hash = new Uint8Array(await new Blob(parts).arrayBuffer())
  const input = hash
  for (let i = 0; i < ITERATIONS; i++) {
    hash = new Uint8Array(await crypto.subtle.digest("SHA-512", new Uint8Array([...hash, ...input])))
  }
  let digits = ""
  for (let i = 0; i < 30; i += 5) {
    // 5 bytes → a number → 5 digits
    const chunk = hash.slice(i, i + 5).reduce((n, byte) => n * 256 + byte, 0)
    digits += String(chunk % 100_000).padStart(5, "0")
  }
  return digits
}

export async function safetyNumber(me: { id: string; keys: string[] }, them: { id: string; keys: string[] }) {
  const [a, b] = await Promise.all([half(me.id, me.keys), half(them.id, them.keys)])
  return [a, b].sort().join("")
}

/** "12345 67890 …" in groups of five. */
export const formatSafetyNumber = (digits: string) => digits.match(/.{1,5}/g)?.join(" ") ?? digits

// Which safety number you marked as verified for a contact (not secret: only a number).
const verifiedKey = (meId: string, userId: string) => `relay-verified:${meId}:${userId}`

export function getVerified(meId: string, userId: string): string | null {
  try {
    return localStorage.getItem(verifiedKey(meId, userId))
  } catch {
    return null
  }
}

export function setVerified(meId: string, userId: string, digits: string | null) {
  try {
    if (digits) localStorage.setItem(verifiedKey(meId, userId), digits)
    else localStorage.removeItem(verifiedKey(meId, userId))
  } catch {
    // storage unavailable: verification just isn't remembered
  }
}
