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
import { SettingRow, SettingsSection } from "./settings-ui"

export function AccountSettings() {
  const me = useRelayStore((s) => s.me)!
  const [confirmReset, setConfirmReset] = useState(false)

  function exportData() {
    const { me, users, contacts, chats, messages } = useRelayStore.getState()
    const data = { exportedAt: new Date().toISOString(), me, users, contacts, chats, messages, settings: useSettingsStore.getState() }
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
        <SettingRow label="Export my data" description="Download your profile, contacts, chats and settings as a JSON file.">
          <Button variant="outline" onClick={exportData}>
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
