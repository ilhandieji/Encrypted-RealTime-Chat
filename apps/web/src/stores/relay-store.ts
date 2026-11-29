"use client"

import { create } from "zustand"
import { getRelayClient, type RelayClient, type RelayEvent } from "@/lib/relay"
import type { Chat, Contact, Me, Message, User } from "@/lib/relay/types"
import { useSettingsStore } from "@/stores/settings-store"

interface RelayState {
  status: "idle" | "loading" | "ready" | "error"
  me: Me | null
  users: Record<string, User>
  contacts: Record<string, Contact>
  chats: Record<string, Chat>
  /** Messages per chat, oldest first. */
  messages: Record<string, Message[]>
  /** userIds currently typing, per chat. */
  typing: Record<string, string[]>
  drafts: Record<string, string>
  activeChatId: string | null
}

/** Actions that only call the client; the UI updates from the events it sends back. */
type Forwarded = Pick<
  RelayClient,
  | "editMessage" | "deleteMessage" | "toggleReaction" | "markUnread" | "sendContactRequest" | "respondToRequest"
  | "removeContact" | "blockUser" | "unblockUser"
>

interface RelayActions extends Forwarded {
  setTyping(chatId: string, isTyping: boolean): void
  setDisappearing(chatId: string, seconds: number | null): Promise<Chat>
  updateProfile: RelayClient["updateProfile"]
  setPresence: RelayClient["setPresence"]
  updatePrivacy: RelayClient["updatePrivacy"]
  init(): () => void
  setActiveChat(chatId: string | null): void
  setDraft(chatId: string, text: string): void
  sendMessage(chatId: string, body: string, replyToId?: string): Promise<void>
  retryMessage(chatId: string, clientId: string): Promise<void>
  markRead(chatId: string): void
  setChatFlags(chatId: string, flags: Parameters<RelayClient["updateChatFlags"]>[1]): Promise<Chat>
  removeChat(chatId: string): Promise<boolean>
  openDirectChat(userId: string): Promise<string>
  createGroup(title: string, memberIds: string[]): Promise<string>
}

export type RelayStore = RelayState & RelayActions

const client = getRelayClient
const byId = <T,>(items: T[], key: (item: T) => string) => Object.fromEntries(items.map((i) => [key(i), i])) as Record<string, T>
const put = <T,>(record: Record<string, T>, key: string, value: T) => ({ ...record, [key]: value })
const omit = <T,>(record: Record<string, T>, key: string) => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
const sortByTime = (messages: Message[]) => [...messages].sort((a, b) => a.createdAt.localeCompare(b.createdAt))

const STATUS_ORDER: Message["status"][] = ["failed", "sending", "sent", "delivered", "read"]
const rank = (status: Message["status"]) => STATUS_ORDER.indexOf(status)

/** Insert or replace a message, matching optimistic copies by clientId. */
function upsertMessage(list: Message[], message: Message) {
  const index = list.findIndex((m) => m.id === message.id || (!!message.clientId && m.clientId === message.clientId))
  if (index === -1) return sortByTime([...list, message])
  const next = [...list]
  const current = next[index]!
  // A late "sent" ack must not overwrite a newer "delivered"/"read" status.
  next[index] = rank(current.status) > rank(message.status) ? { ...message, status: current.status } : message
  return next
}

export const useRelayStore = create<RelayStore>()((set, get) => {
  const setMessages = (chatId: string, update: (list: Message[]) => Message[]) =>
    set((s) => ({ messages: put(s.messages, chatId, update(s.messages[chatId] ?? [])) }))

  const apply = (event: RelayEvent) => {
    switch (event.type) {
      case "message.created":
      case "message.updated": {
        const { message } = event
        setMessages(message.chatId, (list) => upsertMessage(list, message))
        if (event.type === "message.created" && message.authorId !== get().me?.id && get().activeChatId === message.chatId) {
          get().markRead(message.chatId)
        }
        break
      }
      case "message.removed":
        setMessages(event.chatId, (list) => list.filter((m) => m.id !== event.messageId))
        break
      case "message.status": {
        const ids = new Set(event.messageIds)
        setMessages(event.chatId, (list) =>
          list.map((m) => (ids.has(m.id) && rank(event.status) > rank(m.status) ? { ...m, status: event.status } : m)),
        )
        break
      }
      case "chat.upserted":
        set((s) => ({ chats: put(s.chats, event.chat.id, event.chat) }))
        break
      case "chat.removed":
        set((s) => ({ chats: omit(s.chats, event.chatId), messages: omit(s.messages, event.chatId) }))
        break
      case "typing":
        set((s) => {
          const others = (s.typing[event.chatId] ?? []).filter((id) => id !== event.userId)
          return { typing: put(s.typing, event.chatId, event.isTyping ? [...others, event.userId] : others) }
        })
        break
      case "presence":
        set((s) => {
          const user = s.users[event.userId]
          return user ? { users: put(s.users, user.id, { ...user, presence: event.presence, lastSeenAt: event.lastSeenAt }) } : s
        })
        break
      case "user.upserted":
        set((s) => ({ users: put(s.users, event.user.id, event.user) }))
        break
      case "contact.upserted":
        set((s) => ({ contacts: put(s.contacts, event.contact.userId, event.contact) }))
        break
      case "contact.removed":
        set((s) => ({ contacts: omit(s.contacts, event.userId) }))
        break
      case "me.updated":
        set((s) => ({ me: event.me, users: put(s.users, event.me.id, event.me) }))
        break
    }
  }

  return {
    status: "idle",
    me: null,
    users: {},
    contacts: {},
    chats: {},
    messages: {},
    typing: {},
    drafts: {},
    activeChatId: null,

    init() {
      const unsubscribe = client().subscribe(apply)
      if (get().status === "idle") {
        set({ status: "loading" })
        client()
          .bootstrap()
          .then((data) => {
            const messages: Record<string, Message[]> = {}
            for (const message of sortByTime(data.messages)) (messages[message.chatId] ??= []).push(message)
            useSettingsStore.getState().setPrivacy(data.privacy)
            set({
              status: "ready",
              me: data.me,
              users: byId([...data.users, data.me], (u) => u.id),
              contacts: byId(data.contacts, (c) => c.userId),
              chats: byId(data.chats, (c) => c.id),
              messages,
            })
          })
          .catch(() => set({ status: "error" }))
      }
      return unsubscribe
    },

    setActiveChat(chatId) {
      set({ activeChatId: chatId })
      if (chatId) get().markRead(chatId)
    },

    setTyping: (chatId, isTyping) => client().setTyping(chatId, isTyping),

    async setDisappearing(chatId, seconds) {
      const chat = await client().setDisappearing(chatId, seconds)
      apply({ type: "chat.upserted", chat })
      return chat
    },

    setDraft: (chatId, text) => set((s) => ({ drafts: text ? put(s.drafts, chatId, text) : omit(s.drafts, chatId) })),

    async sendMessage(chatId, body, replyToId) {
      const me = get().me
      const text = body.trim()
      if (!me || !text) return
      const clientId = crypto.randomUUID()
      // Optimistic message: shown at once with a clock icon, replaced by the server copy.
      setMessages(chatId, (list) =>
        upsertMessage(list, {
          id: `tmp_${clientId}`, clientId, chatId, authorId: me.id, body: text,
          createdAt: new Date().toISOString(), reactions: [], status: "sending", replyToId,
        }),
      )
      try {
        await client().sendMessage({ chatId, body: text, clientId, replyToId })
      } catch (error) {
        setMessages(chatId, (list) =>
          list.map((m) => (m.clientId === clientId && m.status === "sending" ? { ...m, status: "failed" } : m)),
        )
        throw error
      }
    },

    async retryMessage(chatId, clientId) {
      const failed = get().messages[chatId]?.find((m) => m.clientId === clientId && m.status === "failed")
      if (!failed) return
      setMessages(chatId, (list) => list.filter((m) => m.clientId !== clientId))
      await get().sendMessage(chatId, failed.body, failed.replyToId)
    },

    markRead(chatId) {
      const chat = get().chats[chatId]
      if (!chat || chat.unreadCount === 0 || document.visibilityState === "hidden") return
      set((s) => ({ chats: put(s.chats, chatId, { ...chat, unreadCount: 0 }) }))
      void client().markRead(chatId)
    },

    setChatFlags: (chatId, flags) => client().updateChatFlags(chatId, flags),
    removeChat: async (chatId) => (await client().leaveOrDeleteChat(chatId), true),

    async openDirectChat(userId) {
      const chat = await client().openDirectChat(userId)
      apply({ type: "chat.upserted", chat })
      return chat.id
    },

    async createGroup(title, memberIds) {
      const chat = await client().createGroup({ title, memberIds })
      apply({ type: "chat.upserted", chat })
      return chat.id
    },

    editMessage: (id, body) => client().editMessage(id, body),
    deleteMessage: (id) => client().deleteMessage(id),
    toggleReaction: (id, emoji) => client().toggleReaction(id, emoji),
    markUnread: (chatId) => client().markUnread(chatId),
    sendContactRequest: (username) => client().sendContactRequest(username),
    respondToRequest: (userId, accept) => client().respondToRequest(userId, accept),
    removeContact: (userId) => client().removeContact(userId),
    blockUser: (userId) => client().blockUser(userId),
    unblockUser: (userId) => client().unblockUser(userId),
    // These return the saved profile; apply it here too, so the UI updates even
    // before realtime events exist.
    async updateProfile(patch) {
      const me = await client().updateProfile(patch)
      apply({ type: "me.updated", me })
      return me
    },
    async setPresence(preference) {
      const me = await client().setPresence(preference)
      apply({ type: "me.updated", me })
      return me
    },
    async updatePrivacy(patch) {
      const privacy = await client().updatePrivacy(patch)
      useSettingsStore.getState().setPrivacy(privacy)
      return privacy
    },
  }
})

/** Lets the UI react to events (toasts, notifications) without re-rendering. */
export const onRelayEvent = (listener: (event: RelayEvent) => void) => getRelayClient().subscribe(listener)
