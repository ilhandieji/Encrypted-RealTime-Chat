"use client"

import { useEffect, useRef } from "react"
import { useRouter } from "next/navigation"
import { toast } from "@/components/ui/toast"
import { onRelayEvent, useRelayStore } from "@/stores/relay-store"
import { useSettingsStore } from "@/stores/settings-store"
import { chatTitle, messagePreviewText } from "@/lib/relay/selectors"
import type { ContactStatus } from "@/lib/relay/types"

/**
 * Turns realtime events into in-app toasts and (optionally) desktop notifications.
 * It reads state imperatively with getState(), so it never causes re-renders.
 */
export function NotificationBridge() {
  const router = useRouter()
  const previousContacts = useRef(new Map<string, ContactStatus>())

  useEffect(() => {
    return onRelayEvent((event) => {
      const relay = useRelayStore.getState()
      const settings = useSettingsStore.getState()
      const me = relay.me
      if (!me) return
      const quiet = me.presencePreference === "dnd" || !settings.notifications.inApp

      if (event.type === "message.created") {
        const { message } = event
        const chat = relay.chats[message.chatId]
        if (!chat || message.authorId === me.id || message.system || chat.muted) return
        if (chat.kind === "group" && !settings.notifications.groups) return
        const viewing = relay.activeChatId === chat.id && document.visibilityState === "visible"
        if (viewing) return

        const author = relay.users[message.authorId]?.displayName ?? "Someone"
        const title = chat.kind === "group" ? `${author} · ${chatTitle(chat, relay.users, me.id)}` : author
        const body = settings.notifications.preview ? messagePreviewText(message) : "New message"

        if (settings.notifications.desktop && document.visibilityState === "hidden" && "Notification" in window && Notification.permission === "granted") {
          new Notification(title, { body, tag: chat.id })
        } else if (!quiet) {
          toast.add({
            title,
            description: body,
            actionProps: { children: "Open", onClick: () => router.push(`/chats/${chat.id}`) },
          })
        }
      }

      if (event.type === "contact.upserted") {
        const { contact } = event
        const before = previousContacts.current.get(contact.userId) ?? relay.contacts[contact.userId]?.status
        previousContacts.current.set(contact.userId, contact.status)
        const name = relay.users[contact.userId]?.displayName ?? "Someone"
        if (quiet) return
        if (contact.status === "incoming") {
          toast.add({ title: "New contact request", description: `${name} wants to connect`, actionProps: { children: "View", onClick: () => router.push("/contacts?tab=pending") } })
        }
        if (contact.status === "friend" && before === "outgoing") {
          toast.add({ title: "Request accepted", description: `You and ${name} are now contacts`, type: "success" })
        }
      }
    })
  }, [router])

  return null
}
