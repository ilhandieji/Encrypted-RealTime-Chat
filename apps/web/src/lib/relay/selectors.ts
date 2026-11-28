import type { Chat, Contact, Message, Presence, User } from "./types"

export const PRESENCE_LABEL: Record<Presence, string> = {
  online: "Online",
  away: "Away",
  dnd: "Do not disturb",
  offline: "Offline",
}

export function peerId(chat: Chat, meId: string) {
  return chat.kind === "direct" ? chat.memberIds.find((id) => id !== meId) : undefined
}

export function chatTitle(chat: Chat, users: Record<string, User>, meId: string) {
  if (chat.kind === "group") return chat.title ?? "Group"
  const peer = users[peerId(chat, meId) ?? ""]
  return peer?.displayName ?? "Unknown"
}

export function lastVisibleMessage(messages: Message[] | undefined) {
  return messages?.[messages.length - 1]
}

/** Pinned first, then most recent activity. */
export function sortChats(chats: Chat[]) {
  return [...chats].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
    return b.lastMessageAt.localeCompare(a.lastMessageAt)
  })
}

export function messagePreviewText(message: Message) {
  if (message.deletedAt) return "This message was deleted"
  return message.body.replace(/\s+/g, " ")
}

export function firstName(user: User | undefined) {
  return user?.displayName.split(" ")[0] ?? "Someone"
}

export function contactsWith(contacts: Record<string, Contact>, status: Contact["status"]) {
  return Object.values(contacts).filter((c) => c.status === status)
}

export function typingLabel(userIds: string[], users: Record<string, User>, isGroup: boolean) {
  if (userIds.length === 0) return null
  if (!isGroup) return "typing…"
  const names = userIds.map((id) => firstName(users[id]))
  if (names.length === 1) return `${names[0]} is typing…`
  if (names.length === 2) return `${names[0]} and ${names[1]} are typing…`
  return "Several people are typing…"
}
