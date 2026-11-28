"use client"

import { useMemo } from "react"
import { useRelayStore } from "@/stores/relay-store"
import { chatTitle, contactsWith, peerId, sortChats } from "@/lib/relay/selectors"
import type { Chat } from "@/lib/relay/types"

// Zustand v5: selectors must return stable references (state slices or primitives).
// Derived arrays are computed with useMemo from those slices.

export function useSortedChats() {
  const chats = useRelayStore((s) => s.chats)
  return useMemo(() => sortChats(Object.values(chats)), [chats])
}

/** Unread across non-muted, non-archived chats — the number on the Chats tab. */
export function useTotalUnread() {
  return useRelayStore((s) =>
    Object.values(s.chats).reduce((sum, c) => (c.muted || c.archived ? sum : sum + c.unreadCount), 0),
  )
}

export function usePendingRequestCount() {
  return useRelayStore((s) => Object.values(s.contacts).filter((c) => c.status === "incoming").length)
}

export function useContactsByStatus(status: "friend" | "incoming" | "outgoing" | "blocked") {
  const contacts = useRelayStore((s) => s.contacts)
  return useMemo(() => contactsWith(contacts, status), [contacts, status])
}

/** Title, avatar and peer for a chat row/header. */
export function useChatIdentity(chat: Chat | undefined) {
  const users = useRelayStore((s) => s.users)
  const meId = useRelayStore((s) => s.me?.id ?? "")
  return useMemo(() => {
    if (!chat) return null
    const peer = chat.kind === "direct" ? users[peerId(chat, meId) ?? ""] : undefined
    return {
      title: chatTitle(chat, users, meId),
      color: chat.kind === "group" ? (chat.avatarColor ?? "slate") : (peer?.avatarColor ?? "slate"),
      peer,
      isGroup: chat.kind === "group",
    }
  }, [chat, users, meId])
}
