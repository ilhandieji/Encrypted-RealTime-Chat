import { RelayError, type RelayClient, type RelayEvent, type RelayListener, type SendMessageInput } from "../client"
import type { Chat, Contact, ContactStatus, Me, Message, PresencePreference, ProfilePatch, User } from "../types"
import { createSeed } from "./seed"
import { pickReply } from "./replies"

const MAX_ABOUT = 140
const MAX_NAME = 40

const random = (min: number, max: number) => min + Math.random() * (max - min)
const pick = <T,>(items: T[]): T | undefined => items[Math.floor(Math.random() * items.length)]
const clone = <T,>(value: T): T => structuredClone(value)
const now = () => new Date().toISOString()

/**
 * In-memory stand-in for the NestJS API + Socket.IO gateway. It owns its own "database" and
 * only talks to the UI through promises and events, exactly like the real backend will.
 */
export class MockRelayClient implements RelayClient {
  private me: Me
  private users = new Map<string, User>()
  private directory = new Map<string, User>() // people on Relay you have no relation to yet
  private contacts = new Map<string, Contact>()
  private chats = new Map<string, Chat>()
  private messages = new Map<string, Message>()
  private listeners = new Set<RelayListener>()
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private ambient: ReturnType<typeof setInterval>[] = []
  private readReceipts = true
  private seq = 0

  constructor() {
    const seed = createSeed()
    this.me = seed.me
    seed.users.forEach((u) => this.users.set(u.id, u))
    seed.directory.forEach((u) => this.directory.set(u.id, u))
    seed.contacts.forEach((c) => this.contacts.set(c.userId, c))
    seed.chats.forEach((c) => this.chats.set(c.id, c))
    seed.messages.forEach((m) => this.messages.set(m.id, m))
  }

  // ---------- transport ----------

  private latency = (min = 80, max = 260) => new Promise((resolve) => setTimeout(resolve, random(min, max)))

  private emit(event: RelayEvent) {
    const payload = clone(event)
    this.listeners.forEach((listener) => listener(payload))
  }

  private later(ms: number, fn: () => void) {
    const id = setTimeout(() => (this.timers.delete(id), fn()), ms)
    this.timers.add(id)
  }

  subscribe(listener: RelayListener) {
    this.listeners.add(listener)
    if (this.listeners.size === 1) this.startAmbient()
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) this.stopAmbient()
    }
  }

  async bootstrap() {
    await this.latency(250, 500)
    const all = <T,>(map: Map<string, T>) => [...map.values()]
    return clone({
      me: this.me,
      users: all(this.users),
      contacts: all(this.contacts),
      chats: all(this.chats),
      messages: all(this.messages),
    })
  }

  // ---------- helpers ----------

  private id(prefix: string) {
    return `${prefix}_${Date.now().toString(36)}${++this.seq}`
  }

  private newMessage(chatId: string, authorId: string, extra: Partial<Message>): Message {
    return { id: this.id("m"), chatId, authorId, body: "", createdAt: now(), reactions: [], status: "read", ...extra }
  }

  private newChat(extra: Partial<Chat>): Chat {
    const at = now()
    return {
      id: this.id("c"), kind: "direct", memberIds: [], createdAt: at, lastMessageAt: at,
      unreadCount: 0, pinned: false, muted: false, archived: false, ...extra,
    }
  }

  private requireChat(chatId: string) {
    const chat = this.chats.get(chatId)
    if (!chat?.memberIds.includes(this.me.id)) throw new RelayError("NOT_FOUND", "Chat not found")
    return chat
  }

  private requireOwnMessage(messageId: string) {
    const message = this.messages.get(messageId)
    if (!message) throw new RelayError("NOT_FOUND", "Message not found")
    if (message.authorId !== this.me.id) throw new RelayError("FORBIDDEN", "You can only change your own messages")
    if (message.deletedAt) throw new RelayError("CONFLICT", "This message was deleted")
    return message
  }

  private isReachable(userId: string) {
    const user = this.users.get(userId)
    return !!user && user.presence !== "offline" && this.contacts.get(userId)?.status === "friend"
  }

  private upsertChat(chat: Chat) {
    this.chats.set(chat.id, chat)
    this.emit({ type: "chat.upserted", chat })
    return clone(chat)
  }

  private setContact(userId: string, status: ContactStatus) {
    const contact: Contact = { userId, status, since: now() }
    this.contacts.set(userId, contact)
    this.emit({ type: "contact.upserted", contact })
    return clone(contact)
  }

  private dropContact(userId: string) {
    this.contacts.delete(userId)
    this.emit({ type: "contact.removed", userId })
  }

  /** Stores a message, bumps its chat and announces both. */
  private publish(message: Message, chat: Chat) {
    this.messages.set(message.id, message)
    chat.lastMessageAt = message.createdAt
    chat.archived = false
    this.emit({ type: "message.created", message })
    this.emit({ type: "chat.upserted", chat })
  }

  /** A message from someone else arriving over the "socket". */
  private deliverIncoming(chatId: string, authorId: string, body: string, replyToId?: string) {
    const chat = this.chats.get(chatId)
    if (!chat || this.contacts.get(authorId)?.status === "blocked") return
    chat.unreadCount += 1
    this.publish(this.newMessage(chatId, authorId, { body, replyToId }), chat)
  }

  private simulateTyping(chatId: string, userId: string, then: () => void) {
    this.emit({ type: "typing", chatId, userId, isTyping: true })
    this.later(random(1200, 2800), () => {
      this.emit({ type: "typing", chatId, userId, isTyping: false })
      then()
    })
  }

  /** Delivery ticks and an occasional reply after you send something. */
  private simulateRecipients(message: Message, chat: Chat) {
    const reachable = chat.memberIds.filter((id) => id !== this.me.id && this.isReachable(id))
    if (reachable.length === 0) return
    this.later(random(500, 900), () => this.setStatus(message, "delivered"))

    const readers = reachable.filter((id) => this.users.get(id)?.presence === "online")
    if (readers.length === 0) return
    this.later(random(1500, 2500), () => {
      if (this.readReceipts) this.setStatus(message, "read")
      const replier = chat.kind === "direct" ? readers[0] : Math.random() < 0.6 ? pick(readers) : undefined
      if (!replier || Math.random() < 0.15) return
      this.simulateTyping(chat.id, replier, () =>
        this.deliverIncoming(chat.id, replier, pickReply(message.body), Math.random() < 0.2 ? message.id : undefined),
      )
    })
  }

  private setStatus(message: Message, status: Message["status"]) {
    const stored = this.messages.get(message.id)
    if (!stored || stored.deletedAt) return
    stored.status = status
    this.emit({ type: "message.status", chatId: stored.chatId, messageIds: [stored.id], status })
  }

  // ---------- ambient activity (so the app feels alive) ----------

  private startAmbient() {
    this.ambient.push(
      setInterval(() => this.ambientMessage(), random(35_000, 60_000)),
      setInterval(() => this.ambientPresence(), random(25_000, 40_000)),
    )
  }

  private stopAmbient() {
    this.ambient.forEach(clearInterval)
    this.ambient = []
    this.timers.forEach(clearTimeout)
    this.timers.clear()
  }

  private ambientMessage() {
    const chat = pick([...this.chats.values()].filter((c) => !c.archived))
    const author = chat && pick(chat.memberIds.filter((id) => id !== this.me.id && this.isReachable(id)))
    if (chat && author) this.simulateTyping(chat.id, author, () => this.deliverIncoming(chat.id, author, pickReply("")))
  }

  private ambientPresence() {
    const friends = [...this.contacts.values()].filter((c) => c.status === "friend")
    const user = this.users.get(pick(friends)?.userId ?? "")
    const next = pick(["online", "online", "away", "offline"] as const) ?? "online"
    if (!user || next === user.presence) return
    if (user.presence !== "offline" || next !== "offline") user.lastSeenAt = now()
    user.presence = next
    this.emit({ type: "presence", userId: user.id, presence: next, lastSeenAt: user.lastSeenAt })
  }

  // ---------- messages ----------

  async sendMessage({ chatId, body, clientId, replyToId }: SendMessageInput) {
    await this.latency()
    const chat = this.requireChat(chatId)
    const text = body.trim()
    if (!text) throw new RelayError("VALIDATION", "Message is empty")
    const peer = chat.kind === "direct" ? chat.memberIds.find((id) => id !== this.me.id) : undefined
    if (peer && this.contacts.get(peer)?.status === "blocked") {
      throw new RelayError("FORBIDDEN", "Unblock this contact to send messages")
    }
    const message = this.newMessage(chatId, this.me.id, { body: text, status: "sent", clientId, replyToId })
    this.publish(message, chat)
    this.simulateRecipients(message, chat)
    return clone(message)
  }

  async editMessage(messageId: string, body: string) {
    await this.latency()
    const message = this.requireOwnMessage(messageId)
    if (!body.trim()) throw new RelayError("VALIDATION", "Message is empty")
    Object.assign(message, { body: body.trim(), editedAt: now() })
    this.emit({ type: "message.updated", message })
    return clone(message)
  }

  async deleteMessage(messageId: string) {
    await this.latency()
    const message = this.requireOwnMessage(messageId)
    Object.assign(message, { deletedAt: now(), body: "", reactions: [] })
    this.emit({ type: "message.updated", message })
    return clone(message)
  }

  async toggleReaction(messageId: string, emoji: string) {
    await this.latency(40, 120)
    const message = this.messages.get(messageId)
    if (!message || message.deletedAt) throw new RelayError("NOT_FOUND", "Message not found")
    const reaction = message.reactions.find((r) => r.emoji === emoji)
    if (!reaction) message.reactions.push({ emoji, userIds: [this.me.id] })
    else if (!reaction.userIds.includes(this.me.id)) reaction.userIds.push(this.me.id)
    else {
      reaction.userIds = reaction.userIds.filter((id) => id !== this.me.id)
      message.reactions = message.reactions.filter((r) => r.userIds.length > 0)
    }
    this.emit({ type: "message.updated", message })
    return clone(message)
  }

  async markRead(chatId: string) {
    const chat = this.chats.get(chatId)
    if (!chat || chat.unreadCount === 0) return
    chat.unreadCount = 0
    this.emit({ type: "chat.upserted", chat })
  }

  setTyping() {} // the real client emits `typing` over the socket; nobody listens in the mock

  // ---------- chats ----------

  async openDirectChat(userId: string) {
    await this.latency()
    const existing = [...this.chats.values()].find(
      (c) => c.kind === "direct" && c.memberIds.includes(userId) && c.memberIds.includes(this.me.id),
    )
    if (existing) return existing.archived ? this.upsertChat(Object.assign(existing, { archived: false })) : clone(existing)
    if (this.contacts.get(userId)?.status !== "friend") throw new RelayError("FORBIDDEN", "You can only message your contacts")
    return this.upsertChat(this.newChat({ memberIds: [this.me.id, userId] }))
  }

  async createGroup({ title, memberIds }: { title: string; memberIds: string[] }) {
    await this.latency()
    const name = title.trim()
    if (!name) throw new RelayError("VALIDATION", "Give the group a name")
    const members = memberIds.filter((id) => this.contacts.get(id)?.status === "friend")
    if (members.length === 0) throw new RelayError("VALIDATION", "Add at least one contact")
    const chat = this.newChat({
      kind: "group",
      title: name.slice(0, MAX_NAME),
      avatarColor: pick(["orange", "rose", "violet", "blue", "teal", "green"] as const),
      memberIds: [this.me.id, ...members],
      ownerId: this.me.id,
    })
    this.chats.set(chat.id, chat)
    const body = `${this.me.displayName} created the group “${chat.title}”`
    this.publish(this.newMessage(chat.id, this.me.id, { body, createdAt: chat.createdAt, system: true }), chat)
    return clone(chat)
  }

  async updateChatFlags(chatId: string, flags: Partial<Pick<Chat, "pinned" | "muted" | "archived">>) {
    await this.latency(40, 120)
    return this.upsertChat(Object.assign(this.requireChat(chatId), flags))
  }

  async markUnread(chatId: string) {
    await this.latency(40, 120)
    const chat = this.requireChat(chatId)
    return this.upsertChat(Object.assign(chat, { unreadCount: Math.max(1, chat.unreadCount) }))
  }

  async leaveOrDeleteChat(chatId: string) {
    await this.latency()
    this.requireChat(chatId)
    this.chats.delete(chatId)
    for (const [id, message] of this.messages) if (message.chatId === chatId) this.messages.delete(id)
    this.emit({ type: "chat.removed", chatId })
  }

  // ---------- contacts ----------

  async sendContactRequest(rawUsername: string) {
    await this.latency(200, 450)
    const username = rawUsername.trim().replace(/^@/, "").toLowerCase()
    if (!username) throw new RelayError("VALIDATION", "Enter a username")
    if (username === this.me.username) throw new RelayError("VALIDATION", "That's you!")
    const user = [...this.users.values(), ...this.directory.values()].find((u) => u.username === username)
    if (!user) throw new RelayError("NOT_FOUND", `No one on Relay is called @${username}`)

    const current = this.contacts.get(user.id)?.status
    if (current === "friend") throw new RelayError("CONFLICT", `You and @${username} are already contacts`)
    if (current === "outgoing") throw new RelayError("CONFLICT", "Request already sent")
    if (current === "blocked") throw new RelayError("CONFLICT", `Unblock @${username} first`)

    if (!this.users.has(user.id)) {
      this.users.set(user.id, user)
      this.directory.delete(user.id)
      this.emit({ type: "user.upserted", user })
    }
    // Sending a request to someone who already requested you accepts it (Discord behaviour).
    const status = current === "incoming" ? "friend" : "outgoing"
    const contact = this.setContact(user.id, status)
    if (status === "outgoing" && user.presence !== "offline") {
      this.later(random(4000, 7000), () => this.contacts.get(user.id)?.status === "outgoing" && this.setContact(user.id, "friend"))
    }
    return contact
  }

  async respondToRequest(userId: string, accept: boolean) {
    await this.latency()
    if (this.contacts.get(userId)?.status !== "incoming") throw new RelayError("NOT_FOUND", "Request not found")
    if (accept) this.setContact(userId, "friend")
    else this.dropContact(userId)
  }

  async removeContact(userId: string) {
    await this.latency()
    if (!this.contacts.has(userId)) throw new RelayError("NOT_FOUND", "Contact not found")
    this.dropContact(userId)
  }

  async blockUser(userId: string) {
    await this.latency()
    if (!this.users.has(userId)) throw new RelayError("NOT_FOUND", "User not found")
    return this.setContact(userId, "blocked")
  }

  async unblockUser(userId: string) {
    await this.latency()
    if (this.contacts.get(userId)?.status !== "blocked") throw new RelayError("NOT_FOUND", "User is not blocked")
    this.dropContact(userId)
  }

  // ---------- profile ----------

  async updateProfile(patch: ProfilePatch) {
    await this.latency(200, 400)
    const next = { ...this.me, ...patch }
    next.displayName = next.displayName.trim()
    next.username = next.username.trim().toLowerCase()
    next.about = next.about.trim()
    if (!next.displayName || next.displayName.length > MAX_NAME) {
      throw new RelayError("VALIDATION", `Display name must be 1–${MAX_NAME} characters`)
    }
    if (!/^[a-z0-9_.]{3,20}$/.test(next.username)) {
      throw new RelayError("VALIDATION", "Username: 3–20 characters, lowercase letters, numbers, _ and .")
    }
    if ([...this.users.values(), ...this.directory.values()].some((u) => u.username === next.username)) {
      throw new RelayError("CONFLICT", `@${next.username} is already taken`)
    }
    if (next.about.length > MAX_ABOUT) throw new RelayError("VALIDATION", `About is limited to ${MAX_ABOUT} characters`)
    this.me = next
    this.emit({ type: "me.updated", me: next })
    return clone(next)
  }

  async setPresence(preference: PresencePreference) {
    await this.latency(40, 120)
    this.me.presencePreference = preference
    this.me.presence = preference === "invisible" ? "offline" : preference
    this.emit({ type: "me.updated", me: this.me })
    return clone(this.me)
  }

  setReadReceipts(enabled: boolean) {
    this.readReceipts = enabled
  }
}
