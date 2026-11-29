"use client"

import { useState } from "react"
import Link from "next/link"
import { DownloadIcon, PencilIcon, RotateCcwIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { toast } from "@/components/ui/toast"
import { ConfirmDialog } from "@/components/relay/confirm-dialog"
import { UserAvatar } from "@/components/relay/user-avatar"
import { useRelayStore } from "@/stores/relay-store"
import { useSettingsStore } from "@/stores/settings-store"
import { formatJoined } from "@/lib/format"
import { apiFetch } from "@/lib/api"
import { runAction } from "@/lib/run-action"
import { SettingRow, SettingsSection } from "./settings-ui"

export function AccountSettings() {
  const me = useRelayStore((s) => s.me)!
  const [confirmReset, setConfirmReset] = useState(false)

  // What the server knows about me + what only this device has (the messages).
  async function exportData() {
    const account = await runAction(apiFetch<object>("/me/export"))
    if (!account) return
    const { me, users, chats, messages } = useRelayStore.getState()
    const { accent, textSize, wallpaper, enterToSend, notifications, privacy } = useSettingsStore.getState()
    const data = {
      exportedAt: new Date().toISOString(),
      account,
      thisDevice: {
        note: "Your message history exists only on your devices. This is the history of this browser.",
        users,
        chats,
        messages,
        settings: { accent, textSize, wallpaper, enterToSend, notifications, privacy },
      },
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }))
    const link = Object.assign(document.createElement("a"), { href: url, download: `relay-export-${me?.username}.json` })
    link.click()
    URL.revokeObjectURL(url)
    toast.add({ title: "Export ready", description: "Your data was downloaded as JSON." })
  }

  return (
    <>
      <SettingsSection title="Account">
        <div className="flex flex-wrap items-center gap-4 py-4">
          <UserAvatar name={me.displayName} color={me.avatarColor} presence={me.presence} size="lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{me.displayName}</p>
            <p className="truncate text-sm text-muted-foreground">@{me.username}</p>
          </div>
          <Button variant="outline" render={<Link href="/profile" />} nativeButton={false}>
            <PencilIcon /> Edit profile
          </Button>
        </div>
        <SettingRow label="Email" description="Used to sign in. Changing it arrives with authentication.">
          <span className="text-sm text-muted-foreground">{me.email}</span>
        </SettingRow>
        <SettingRow label="Member since">
          <span className="text-sm text-muted-foreground">{formatJoined(me.joinedAt)}</span>
        </SettingRow>
      </SettingsSection>

      <SettingsSection title="Your data">
        <SettingRow label="Export my data" description="A JSON file with everything the server stores about you, plus the message history of this device (the server has none).">
          <Button variant="outline" onClick={() => void exportData()}>
            <DownloadIcon /> Export
          </Button>
        </SettingRow>
        <SettingRow label="Reset preferences" description="Theme stays; accent, text size, notification and privacy settings go back to defaults.">
          <Button variant="outline" onClick={() => setConfirmReset(true)}>
            <RotateCcwIcon /> Reset
          </Button>
        </SettingRow>
      </SettingsSection>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset preferences?"
        description="Accent color, text size, notification and privacy settings return to their defaults."
        confirmLabel="Reset"
        onConfirm={() => {
          useSettingsStore.getState().reset()
          toast.add({ title: "Preferences reset" })
        }}
      />
    </>
  )
}
