import type {
  Bootstrap,
  Chat,
  Contact,
  Me,
  Message,
  Presence,
  PresencePreference,
  ProfilePatch,
  User,
} from "./types"

/**
 * Realtime events pushed by the server. With the real backend these arrive over
 * Socket.IO; the mock client emits the same events from timers.
 */
export type RelayEvent =
  | { type: "message.created"; message: Message }
  | { type: "message.updated"; message: Message }
  | { type: "message.status"; chatId: string; messageIds: string[]; status: Message["status"] }
  | { type: "chat.upserted"; chat: Chat }
  | { type: "chat.removed"; chatId: string }
  | { type: "typing"; chatId: string; userId: string; isTyping: boolean }
  | { type: "presence"; userId: string; presence: Presence; lastSeenAt: string }
  | { type: "user.upserted"; user: User }
  | { type: "contact.upserted"; contact: Contact }
  | { type: "contact.removed"; userId: string }
  | { type: "me.updated"; me: Me }

export type RelayListener = (event: RelayEvent) => void

export interface SendMessageInput {
  chatId: string
  body: string
  clientId: string
  replyToId?: string
}

/** Everything the UI may ask of the backend. The UI depends only on this interface. */
export interface RelayClient {
  bootstrap(): Promise<Bootstrap>
  subscribe(listener: RelayListener): () => void

  // messages
  sendMessage(input: SendMessageInput): Promise<Message>
  editMessage(messageId: string, body: string): Promise<Message>
  deleteMessage(messageId: string): Promise<Message>
  toggleReaction(messageId: string, emoji: string): Promise<Message>
  markRead(chatId: string): Promise<void>
  setTyping(chatId: string, isTyping: boolean): void

  // chats
  openDirectChat(userId: string): Promise<Chat>
  createGroup(input: { title: string; memberIds: string[] }): Promise<Chat>
  updateChatFlags(chatId: string, flags: Partial<Pick<Chat, "pinned" | "muted" | "archived">>): Promise<Chat>
  markUnread(chatId: string): Promise<Chat>
  leaveOrDeleteChat(chatId: string): Promise<void>

  // contacts (Discord-style friend requests)
  sendContactRequest(username: string): Promise<Contact>
  respondToRequest(userId: string, accept: boolean): Promise<void>
  removeContact(userId: string): Promise<void>
  blockUser(userId: string): Promise<Contact>
  unblockUser(userId: string): Promise<void>

  // profile
  updateProfile(patch: ProfilePatch): Promise<Me>
  setPresence(preference: PresencePreference): Promise<Me>
  setReadReceipts(enabled: boolean): void
}

export class RelayError extends Error {
  constructor(
    public readonly code: "NOT_FOUND" | "CONFLICT" | "VALIDATION" | "FORBIDDEN",
    message: string,
  ) {
    super(message)
  }
}
