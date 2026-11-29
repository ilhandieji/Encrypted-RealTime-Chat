import { ApiError, apiFetch } from "@/lib/api"
import { RelayError, type RelayClient, type RelayEvent, type RelayListener, type SendMessageInput } from "./client"
import { ConversationEngine } from "./conversations"
import { connectSocket } from "./socket"
import type { Bootstrap, Chat, Contact, Me, PresencePreference, PrivacySettings, ProfilePatch, User } from "./types"

const CODES: Record<number, RelayError["code"]> = { 400: "VALIDATION", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT" }

/** Turns API errors into RelayError, whose message the UI shows. */
async function relay<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise
  } catch (error) {
    if (error instanceof ApiError && CODES[error.status]) throw new RelayError(CODES[error.status]!, error.message)
    throw error
  }
}

const call = <T,>(path: string, init?: Parameters<typeof apiFetch>[1]) => relay(apiFetch<T>(path, init))

/**
 * Talks to the NestJS API with `apiFetch` (httpOnly cookies, automatic refresh).
 * Methods are filled in phase by phase, following BACKEND_ROADMAP.md.
 */
export class ApiRelayClient implements RelayClient {
  // Until sockets exist (Phase 5), the client announces the results of its own calls
  // as RelayEvents, so the store updates the same way it will with server events.
  private listeners = new Set<RelayListener>()

  subscribe(listener: RelayListener) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  private emit(event: RelayEvent) {
    for (const listener of this.listeners) listener(event)
  }

  private readonly conversations = new ConversationEngine((event) => this.emit(event))

  private socketStarted = false
  private socket?: ReturnType<typeof connectSocket>

  // Server pushes turn into the same RelayEvents the store already handles.
  private startRealtime() {
    if (this.socketStarted) return
    this.socketStarted = true
    const socket = (this.socket = connectSocket({
      typing: (data: { conversationId: string; payload: string }) => this.conversations.receiveTyping(data.conversationId, data.payload),
      ready: () => void this.conversations.pollNow(),
      envelopes: () => void this.conversations.pollNow(),
      conversations: () => void this.conversations.refreshNow(),
      contact: (data: { removed?: string; contact?: Contact; user?: User }) => {
        if (data.removed) return this.emit({ type: "contact.removed", userId: data.removed })
        if (data.user) this.emit({ type: "user.upserted", user: data.user })
        if (data.contact) this.emit({ type: "contact.upserted", contact: data.contact })
      },
      user: (user: User) => this.emit({ type: "user.upserted", user }),
      me: (me: Me) => this.emit({ type: "me.updated", me }),
      presence: (data: { userId: string; presence: User["presence"]; lastSeenAt: string | null }) => this.emit({ type: "presence", ...data }),
    }))
    this.conversations.setSignalTransport((conversationId, payload) => socket.emit("typing", { conversationId, payload }))
  }

  // Contact routes answer with my row + the other user as I may see them.
  private async saveContact(path: string, init: Parameters<typeof apiFetch>[1]) {
    const { contact, user } = await call<{ contact: Contact; user: User }>(path, init)
    this.emit({ type: "user.upserted", user })
    this.emit({ type: "contact.upserted", contact })
    return contact
  }

  private async dropContact(path: string, init: Parameters<typeof apiFetch>[1], userId: string) {
    await call(path, init)
    this.emit({ type: "contact.removed", userId })
  }

  // Phase 1 — profile and privacy (+ Phase 4: conversations and the local history)
  async bootstrap(): Promise<Bootstrap> {
    const account = await call<Bootstrap>("/me/bootstrap")
    const local = await this.conversations.load(account.me.id, account.privacy.readReceipts)
    this.startRealtime()
    const users = new Map([...local.users, ...account.users].map((u) => [u.id, u]))
    return { ...account, users: [...users.values()], chats: local.chats, messages: local.messages }
  }
  updateProfile = (patch: ProfilePatch) => call<Me>("/me", { method: "PATCH", json: patch })
  setPresence = (preference: PresencePreference) => call<Me>("/me/presence", { method: "PATCH", json: { preference } })
  async updatePrivacy(patch: Partial<PrivacySettings>) {
    const privacy = await call<PrivacySettings>("/me/privacy", { method: "PATCH", json: patch })
    this.conversations.setReadReceipts(privacy.readReceipts)
    return privacy
  }

  // The socket joins its device's room only if the session already had a device when it
  // connected; after the first sign-in the device appears later, so reconnect once.
  deviceReady() {
    this.socket?.disconnect().connect()
    void this.conversations.pollNow()
  }

  // Phase 5 — realtime (encrypted typing signal over the socket)
  setTyping = (chatId: string, isTyping: boolean) => this.conversations.setTyping(chatId, isTyping)

  // Phase 4 — end-to-end encrypted conversations (see conversations.ts)
  sendMessage = ({ chatId, body, clientId, replyToId }: SendMessageInput) => relay(this.conversations.sendMessage(chatId, body, clientId, replyToId))
  editMessage = (messageId: string, body: string) => relay(this.conversations.editMessage(messageId, body))
  deleteMessage = (messageId: string) => relay(this.conversations.deleteMessage(messageId))
  toggleReaction = (messageId: string, emoji: string) => relay(this.conversations.toggleReaction(messageId, emoji))
  markRead = (chatId: string) => this.conversations.markRead(chatId)
  openDirectChat = (userId: string) => relay(this.conversations.openDirect(userId))
  createGroup = ({ title, memberIds }: { title: string; memberIds: string[] }) => relay(this.conversations.createGroup(title, memberIds))
  leaveOrDeleteChat = (chatId: string) => relay(this.conversations.leaveOrDelete(chatId))
  // Stored only on this device
  updateChatFlags = (chatId: string, flags: Partial<Pick<Chat, "pinned" | "muted" | "archived">>) => this.conversations.updateChatFlags(chatId, flags)
  markUnread = (chatId: string) => this.conversations.markUnread(chatId)
  // Phase 6 — disappearing messages (an encrypted setting every device enforces)
  setDisappearing = (chatId: string, seconds: number | null) => relay(this.conversations.setDisappearing(chatId, seconds))

  // Phase 2 — contacts
  sendContactRequest = (username: string) => this.saveContact("/contacts/requests", { method: "POST", json: { username } })

  async respondToRequest(userId: string, accept: boolean) {
    const path = `/contacts/requests/${encodeURIComponent(userId)}`
    if (accept) await this.saveContact(`${path}/accept`, { method: "POST" })
    else await this.dropContact(`${path}/decline`, { method: "POST" }, userId)
  }

  removeContact = (userId: string) => this.dropContact(`/contacts/${encodeURIComponent(userId)}`, { method: "DELETE" }, userId)
  blockUser = (userId: string) => this.saveContact(`/blocks/${encodeURIComponent(userId)}`, { method: "POST" })
  unblockUser = (userId: string) => this.dropContact(`/blocks/${encodeURIComponent(userId)}`, { method: "DELETE" }, userId)
}
