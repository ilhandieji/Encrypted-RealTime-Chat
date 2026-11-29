"use client"

import { useEffect, useState } from "react"
import { LaptopIcon, ShieldCheckIcon, Trash2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/relay/confirm-dialog"
import { apiFetch } from "@/lib/api"
import { cryptoCall } from "@/lib/crypto/crypto-client"
import type { OwnDevice } from "@/lib/crypto/device-setup"
import { formatJoined, formatLastSeen } from "@/lib/format"
import { runAction } from "@/lib/run-action"
import { useAuthStore } from "@/stores/auth-store"
import { useDeviceStore } from "@/stores/device-store"
import { SettingRow, SettingsSection } from "./settings-ui"

/** Short, readable fingerprint of a public key: "3F2A 91C0 …". */
async function keyFingerprint(publicKey: string) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(publicKey)))
  return Array.from(bytes.slice(0, 10), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase().match(/.{4}/g)!.join(" ")
}

export function DevicesSettings() {
  const userId = useAuthStore((s) => s.user?.id)
  const deviceStatus = useDeviceStore((s) => s.status)
  const deviceError = useDeviceStore((s) => s.error)
  const [devices, setDevices] = useState<OwnDevice[] | null>(null)
  const [fingerprints, setFingerprints] = useState<Record<string, string>>({})
  const [revoking, setRevoking] = useState<OwnDevice | null>(null)

  useEffect(() => {
    if (deviceStatus !== "ready") return
    let cancelled = false
    void apiFetch<OwnDevice[]>("/devices").then(async (list) => {
      const prints = Object.fromEntries(await Promise.all(list.map(async (d) => [d.id, await keyFingerprint(d.signaturePublicKey)])))
      if (!cancelled) {
        setDevices(list)
        setFingerprints(prints)
      }
    })
    return () => {
      cancelled = true
    }
  }, [deviceStatus])

  async function revoke(device: OwnDevice) {
    await runAction(apiFetch(`/devices/${device.id}`, { method: "DELETE" }), "Device removed")
    if (device.current && userId) {
      // This browser was signed out by the API; its keys are useless now.
      await cryptoCall("forget", userId)
      await useAuthStore.getState().logout()
      return
    }
    setDevices((list) => list?.filter((d) => d.id !== device.id) ?? null)
  }

  return (
    <>
      <SettingsSection
        title="Your devices"
        description="Each browser you sign in on has its own encryption keys. A new device only receives messages sent after it was added — your history stays on the device that has it."
      >
        {deviceStatus === "error" && (
          <p role="alert" className="py-4 text-sm text-destructive">
            Encryption keys could not be set up on this browser: {deviceError}
          </p>
        )}
        {deviceStatus !== "error" && !devices && <p className="py-4 text-sm text-muted-foreground">Loading devices…</p>}
        {devices?.map((device) => (
          <SettingRow
            key={device.id}
            label={device.current ? `${device.name} · this device` : device.name}
            description={
              <>
                Added {formatJoined(device.createdAt)} · {formatLastSeen(device.lastSeenAt).replace("last seen", "active")}
                <span className="mt-1 block font-mono text-xs tracking-wide">Key {fingerprints[device.id] ?? "…"}</span>
              </>
            }
          >
            <Button variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setRevoking(device)}>
              <Trash2Icon /> {device.current ? "Sign out & remove" : "Remove"}
            </Button>
          </SettingRow>
        ))}
      </SettingsSection>

      <SettingsSection title="How your messages are protected">
        <SettingRow label="End-to-end encrypted" description="Messages are encrypted on your device with MLS. Relay's servers only pass on encrypted data and delete it once delivered.">
          <ShieldCheckIcon className="size-5 text-presence-online" aria-hidden />
        </SettingRow>
        <SettingRow label="History lives on this device" description="Clearing this site's data in your browser deletes your keys and your message history here.">
          <LaptopIcon className="size-5 text-muted-foreground" aria-hidden />
        </SettingRow>
      </SettingsSection>

      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={revoking?.current ? "Remove this device?" : `Remove ${revoking?.name ?? "device"}?`}
        description={
          revoking?.current
            ? "You will be signed out here and this browser's keys will be deleted. Signing in again creates a new device without your old history."
            : "That browser will be signed out and can no longer read new messages. Your contacts will see that your devices changed."
        }
        confirmLabel="Remove device"
        destructive
        onConfirm={() => (revoking ? revoke(revoking) : undefined)}
      />
    </>
  )
}
