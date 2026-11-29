// The message history of this device, encrypted in the vault. Runs inside the crypto
// worker. Nothing here ever goes to the server: if this browser's data is cleared,
// the history is gone (by design, see docs/privacy-model.md).
import type { AvatarColor, Message } from "../relay/types"
import { removePrefix, sealedGet, sealedSet } from "./vault"

/** What only this device knows about a chat. */
export interface LocalChat {
  id: string
  title?: string
  avatarColor?: AvatarColor
  pinned: boolean
  muted: boolean
  archived: boolean
  manualUnread: boolean
  hidden: boolean
  lastReadAt: string
  /** Latest read receipt per member: userId → ISO time. */
  readBy: Record<string, string>
  /** Latest delivery receipt per member (their device received our messages). */
  deliveredBy?: Record<string, string>
  /** Disappearing messages timer agreed in this chat (seconds). */
  timerSeconds?: number
}

const chatsName = (userId: string) => `chats:${userId}`
const messagesName = (userId: string, chatId: string) => `msgs:${userId}:${chatId}`

export async function historyLoad(userId: string) {
  const chats = (await sealedGet<LocalChat[]>(chatsName(userId))) ?? []
  const messages: Record<string, Message[]> = {}
  for (const chat of chats) messages[chat.id] = (await sealedGet<Message[]>(messagesName(userId, chat.id))) ?? []
  return { chats, messages }
}

export async function historySaveChat(userId: string, chat: LocalChat) {
  const chats = (await sealedGet<LocalChat[]>(chatsName(userId))) ?? []
  await sealedSet(chatsName(userId), [...chats.filter((c) => c.id !== chat.id), chat])
}

export async function historySaveMessages(userId: string, chatId: string, messages: Message[]) {
  await sealedSet(messagesName(userId, chatId), messages)
}

export async function historyDropChat(userId: string, chatId: string) {
  const chats = (await sealedGet<LocalChat[]>(chatsName(userId))) ?? []
  await sealedSet(chatsName(userId), chats.filter((c) => c.id !== chatId))
  await removePrefix(messagesName(userId, chatId))
}
