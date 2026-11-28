"use client"

import { useState } from "react"
import { BellIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { UserAvatar } from "@/components/relay/user-avatar"
import { useSortedChats } from "@/hooks/use-relay"
import { useRelayStore } from "@/stores/relay-store"
import { useSettingsStore } from "@/stores/settings-store"
import { chatTitle, peerId } from "@/lib/relay/selectors"
import { runAction } from "@/lib/run-action"
import { SettingRow, SettingsSection } from "./settings-ui"

function initialPermission(): NotificationPermission | "unsupported" {
  return typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported"
}

export function NotificationSettings() {
  const notifications = useSettingsStore((s) => s.notifications)
  const setNotifications = useSettingsStore((s) => s.setNotifications)
  const presence = useRelayStore((s) => s.me?.presencePreference)
  const [permission, setPermission] = useState(initialPermission)

  async function enableDesktop() {
    if (permission === "unsupported") return
    const result = await Notification.requestPermission()
    setPermission(result)
    if (result === "granted") setNotifications({ desktop: true })
  }

  return (
    <>
      {presence === "dnd" && (
        <p role="status" className="flex items-center gap-2 rounded-xl bg-primary-soft px-4 py-3 text-sm">
          <BellIcon className="size-4 text-primary-strong" /> Your status is Do not disturb, so in-app notifications are paused.
        </p>
      )}
      <SettingsSection title="Messages">
        <SettingRow label="In-app notifications" description="A small pop-up when a message arrives in another chat." htmlFor="n-inapp">
          <Switch id="n-inapp" checked={notifications.inApp} onCheckedChange={(inApp) => setNotifications({ inApp })} />
        </SettingRow>
        <SettingRow label="Show message preview" description="Include the message text in notifications." htmlFor="n-preview">
          <Switch id="n-preview" checked={notifications.preview} onCheckedChange={(preview) => setNotifications({ preview })} />
        </SettingRow>
        <SettingRow label="Group chats" description="Notify for new messages in groups." htmlFor="n-groups">
          <Switch id="n-groups" checked={notifications.groups} onCheckedChange={(groups) => setNotifications({ groups })} />
        </SettingRow>
        <SettingRow
          label="Desktop notifications"
          description={
            permission === "denied"
              ? "Blocked by your browser. Allow notifications for this site in the browser settings."
              : permission === "unsupported"
                ? "This browser doesn't support notifications."
                : "Shown by your system while Relay is in a background tab."
          }
          htmlFor={permission === "granted" ? "n-desktop" : undefined}
        >
          {permission === "granted" ? (
            <Switch id="n-desktop" checked={notifications.desktop} onCheckedChange={(desktop) => setNotifications({ desktop })} />
          ) : (
            <Button variant="outline" disabled={permission !== "default"} onClick={() => void enableDesktop()}>
              Enable
            </Button>
          )}
        </SettingRow>
      </SettingsSection>
      <MutedChats />
    </>
  )
}

function MutedChats() {
  const chats = useSortedChats()
  const users = useRelayStore((s) => s.users)
  const meId = useRelayStore((s) => s.me?.id ?? "")
  const setChatFlags = useRelayStore((s) => s.setChatFlags)
  const muted = chats.filter((c) => c.muted)

  return (
    <SettingsSection title="Muted chats" description="Muted chats never show pop-ups and their unread count turns grey.">
      {muted.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">No muted chats. Mute one from its menu in the chat list.</p>
      ) : (
        muted.map((chat) => {
          const title = chatTitle(chat, users, meId)
          const peer = users[peerId(chat, meId) ?? ""]
          return (
            <div key={chat.id} className="flex items-center gap-3 py-3">
              <UserAvatar name={title} color={chat.kind === "group" ? chat.avatarColor : peer?.avatarColor} group={chat.kind === "group"} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{title}</span>
              <Button variant="outline" size="sm" onClick={() => void runAction(setChatFlags(chat.id, { muted: false }), `${title} unmuted`)}>
                Unmute
              </Button>
            </div>
          )
        })
      )}
    </SettingsSection>
  )
}
