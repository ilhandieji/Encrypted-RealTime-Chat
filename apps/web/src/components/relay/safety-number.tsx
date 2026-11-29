"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { apiFetch } from "@/lib/api"
import { formatSafetyNumber, safetyNumber, setVerified } from "@/lib/crypto/safety-number"
import type { User } from "@/lib/relay/types"

type PublicDevice = { id: string; signaturePublicKey: string }

/** Computes the safety number for me + a contact from both sides' current device keys. */
export function useSafetyNumber(meId: string | undefined, user: User, enabled: boolean) {
  const [state, setState] = useState<{ digits: string; theirDevices: number } | null>(null)
  useEffect(() => {
    if (!enabled || !meId) return
    let cancelled = false
    void Promise.all([apiFetch<PublicDevice[]>(`/users/${meId}/devices`), apiFetch<PublicDevice[]>(`/users/${user.id}/devices`)])
      .then(async ([mine, theirs]) => {
        const digits = await safetyNumber(
          { id: meId, keys: mine.map((d) => d.signaturePublicKey) },
          { id: user.id, keys: theirs.map((d) => d.signaturePublicKey) },
        )
        if (!cancelled) setState({ digits, theirDevices: theirs.length })
      })
      .catch(() => !cancelled && setState(null))
    return () => {
      cancelled = true
    }
  }, [meId, user.id, enabled])
  return state
}

/** The 60 digits + a button to mark them verified. Shown inside the profile panel. */
export function SafetyNumberDetails({
  meId,
  user,
  digits,
  theirDevices,
  verified,
  onVerifiedChange,
}: {
  meId: string
  user: User
  digits: string
  theirDevices: number
  verified: boolean
  onVerifiedChange: () => void
}) {
  function toggle() {
    setVerified(meId, user.id, verified ? null : digits)
    onVerifiedChange()
  }
  return (
    <div className="w-full space-y-3 rounded-2xl border p-4 text-start text-sm">
      <p className="text-muted-foreground">
        Compare these numbers with {user.displayName} in person or on a call. If they match, nobody is between you. They change when either of you adds or
        removes a device ({user.displayName} has {theirDevices} {theirDevices === 1 ? "device" : "devices"}).
      </p>
      <p aria-label="Safety number" className="grid grid-cols-4 gap-x-3 gap-y-1.5 rounded-xl bg-muted p-3 text-center font-mono tracking-wider">
        {formatSafetyNumber(digits)
          .split(" ")
          .map((group, i) => (
            <span key={i}>{group}</span>
          ))}
      </p>
      <Button variant={verified ? "outline" : "default"} className="w-full" onClick={toggle}>
        {verified ? "Clear verification" : "Mark as verified"}
      </Button>
    </div>
  )
}
