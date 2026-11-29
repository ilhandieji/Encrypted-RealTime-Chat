"use client"

// The E2EE conversation engine (Phase 4). Local-first:
// - history lives only on this device (encrypted in IndexedDB, via the crypto worker),
// - the server only routes encrypted MLS envelopes, which this engine polls and acks,
// - edits, deletions, reactions and read receipts are encrypted messages too.
import { ApiError, apiFetch } from "@/lib/api"
import { cryptoCall } from "@/lib/crypto/crypto-client"
import { toBase64url } from "@/lib/crypto/encoding"
import type { LocalChat } from "@/lib/crypto/history"
import { RelayError, type RelayEvent } from "./client"
import { type AvatarColor, type Chat, DISAPPEARING_OPTIONS, type Message, type User } from "./types"

interface ServerConversation {
  id: string
  kind: "direct" | "group"
  groupId: string
  epoch: number
  ownerId: string | null
  memberIds: string[]
  createdAt: string
}

interface Envelope {
  id: string
  conversationId: string
  kind: "welcome" | "commit" | "application"
  payload: string
  createdAt: string
}

/** What travels inside an encrypted MLS message (signed by the sending device). */
type Content =
  | { k: "msg"; id: string; text: string; replyTo?: string; ttl?: number }
  | { k: "edit"; id: string; text: string }
  | { k: "del"; id: string }
  | { k: "react"; id: string; emoji: string; on: boolean }
  | { k: "read"; upTo: string }
  | { k: "recv"; upTo: string } // delivery receipt: my device got your messages up to here
  | { k: "typing"; on: boolean } // only over the socket, never stored
  | { k: "timer"; seconds: number | null } // disappearing messages on/off for this chat
  | { k: "meta"; title: string; color: AvatarColor; created?: boolean }
type Inner = Content & { v: 1; from: { u: string; d: string }; at: string }

// Fallback only: the socket wakes the engine as soon as something arrives.
const POLL_MS = 15_000
// Typing: tell others at most every 3 s while typing; hide their indicator after 6 s of silence.
const TYPING_SEND_MS = 3000
const TYPING_SHOW_MS = 6000
const MAX_TEXT = 4000
const SWEEP_MS = 30_000 // how often expired disappearing messages are deleted
const validTimer = (seconds: unknown): number | undefined =>
  DISAPPEARING_OPTIONS.find((option) => option === seconds)
const timerLabel = (seconds: number) => (seconds >= 604_800 ? "1 week" : seconds >= 86_400 ? "1 day" : "1 hour")
const GROUP_COLORS: AvatarColor[] = ["orange", "rose", "violet", "blue", "teal", "green"]
const now = () => new Date().toISOString()
const sortByTime = (list: Message[]) => [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt))

export class ConversationEngine {
  private userId = ""
  private deviceId = ""
  private readReceipts = true
  private conversations = new Map<string, ServerConversation>()
  private local = new Map<string, LocalChat>()
  private messages = new Map<string, Message[]>()
  private names = new Map<string, string>() // userId → display name, for system messages
  private timer?: ReturnType<typeof setTimeout>
  // All MLS state changes run one at a time (sending, receiving, group changes).
  private lock: Promise<unknown> = Promise.resolve()
  private typingSentAt = new Map<string, number>() // chatId → when I last said "typing"
  private typingTimers = new Map<string, ReturnType<typeof setTimeout>>() // `${chatId}:${userId}`
  private sendSignal?: (conversationId: string, payload: string) => void

  constructor(private readonly emit: (event: RelayEvent) => void) {}

  /** The socket sends ephemeral signals (typing) for the engine. */
  setSignalTransport(send: (conversationId: string, payload: string) => void) {
    this.sendSignal = send
  }

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.lock.then(fn, fn)
    this.lock = run.catch(() => undefined)
    return run
  }

  /** Pushed by the socket: something is waiting in this device's mailbox. */
  pollNow() {
    return this.exclusive(() => this.receive()).catch(() => undefined)
  }

  /** Pushed by the socket: a conversation was created or someone left. */
  refreshNow() {
    return this.exclusive(() => this.refreshConversations()).catch(() => undefined)
  }

  setReadReceipts(enabled: boolean) {
    this.readReceipts = enabled
  }

  // ---------- start ----------

  async load(userId: string, readReceipts: boolean) {
    this.userId = userId
    this.readReceipts = readReceipts
    const [history, server] = await Promise.all([
      cryptoCall("historyLoad", userId),
      apiFetch<{ conversations: ServerConversation[]; users: User[] }>("/conversations"),
    ])
    for (const chat of history.chats) this.local.set(chat.id, chat)
    for (const [chatId, list] of Object.entries(history.messages)) this.messages.set(chatId, list)
    for (const conversation of server.conversations) this.conversations.set(conversation.id, conversation)
    for (const user of server.users) this.names.set(user.id, user.displayName)
    this.startPolling()
    this.sweep()
    setInterval(() => this.sweep(), SWEEP_MS)
    const chats = server.conversations.filter((c) => !this.localFor(c).hidden).map((c) => this.toChat(c))
    return { chats, messages: chats.flatMap((c) => this.messages.get(c.id) ?? []), users: server.users }
  }

  private startPolling() {
    clearTimeout(this.timer)
    const tick = async () => {
      await this.exclusive(() => this.receive()).catch(() => undefined)
      this.timer = setTimeout(tick, POLL_MS)
    }
    void tick()
  }

  // ---------- local state ----------

  private localFor(conversation: ServerConversation): LocalChat {
    let chat = this.local.get(conversation.id)
    if (!chat) {
      chat = { id: conversation.id, pinned: false, muted: false, archived: false, manualUnread: false, hidden: false, lastReadAt: conversation.createdAt, readBy: {} }
      this.local.set(conversation.id, chat)
    }
    return chat
  }

  private toChat(conversation: ServerConversation): Chat {
    const local = this.localFor(conversation)
    const list = this.messages.get(conversation.id) ?? []
    let unread = list.filter((m) => m.authorId !== this.userId && !m.system && !m.deletedAt && m.createdAt > local.lastReadAt).length
    if (unread === 0 && local.manualUnread) unread = 1
    return {
      id: conversation.id,
      kind: conversation.kind,
      title: conversation.kind === "group" ? (local.title ?? "Group") : undefined,
      avatarColor: local.avatarColor,
      memberIds: conversation.memberIds,
      ownerId: conversation.ownerId ?? undefined,
      createdAt: conversation.createdAt,
      lastMessageAt: list.at(-1)?.createdAt ?? conversation.createdAt,
      unreadCount: unread,
      pinned: local.pinned,
      muted: local.muted,
      archived: local.archived,
      disappearingSeconds: local.timerSeconds,
    }
  }

  private conversation(chatId: string) {
    const conversation = this.conversations.get(chatId)
    if (!conversation) throw new RelayError("NOT_FOUND", "Chat not found")
    return conversation
  }

  private async saveChat(conversation: ServerConversation, announce = true) {
    await cryptoCall("historySaveChat", this.userId, this.localFor(conversation))
    if (announce && !this.localFor(conversation).hidden) this.emit({ type: "chat.upserted", chat: this.toChat(conversation) })
  }

  private async saveMessages(chatId: string) {
    await cryptoCall("historySaveMessages", this.userId, chatId, this.messages.get(chatId) ?? [])
  }

  private findMessage(messageId: string) {
    for (const [chatId, list] of this.messages) {
      const message = list.find((m) => m.id === messageId)
      if (message) return { chatId, message }
    }
    throw new RelayError("NOT_FOUND", "Message not found")
  }

  // ---------- receiving ----------

  /** Fetches waiting envelopes, handles them in order, acks them (the server deletes them). */
  private async receive() {
    // No mailbox before this browser is a registered device (first sign-in).
    if (!this.deviceId && !(await cryptoCall("getDevice", this.userId))?.deviceId) return
    for (;;) {
      const envelopes = await apiFetch<Envelope[]>("/envelopes")
      if (envelopes.length === 0) return
      const received = new Map<string, string>() // conversationId → newest message time
      for (const envelope of envelopes) {
        try {
          const at = await this.handle(envelope)
          if (at) received.set(envelope.conversationId, at)
        } catch (error) {
          // Undecryptable or invalid: it can never succeed later, so drop it.
          console.warn(`Dropped ${envelope.kind} envelope:`, error)
        }
      }
      await apiFetch("/envelopes/ack", { method: "POST", json: { ids: envelopes.map((e) => e.id) } })
      // One encrypted delivery receipt per conversation (the server never learns it is one).
      for (const [conversationId, upTo] of received) {
        const conversation = this.conversations.get(conversationId)
        if (conversation) await this.send(conversation, { k: "recv", upTo }).catch(() => undefined)
      }
      if (envelopes.length < 100) return
    }
  }

  /** Returns the message time when this was a new message from someone else. */
  private async handle(envelope: Envelope): Promise<string | undefined> {
    if (envelope.kind === "welcome") {
      await cryptoCall("mlsJoin", this.userId, envelope.payload)
      await this.refreshConversations()
      return
    }
    let conversation = this.conversations.get(envelope.conversationId)
    if (!conversation) {
      await this.refreshConversations()
      conversation = this.conversations.get(envelope.conversationId)
      if (!conversation) return
    }
    const result = await cryptoCall("mlsProcess", this.userId, conversation.groupId, envelope.payload)
    if (result.type === "commit") {
      conversation.epoch = result.epoch
      return
    }
    return this.apply(conversation, JSON.parse(result.payload) as Inner, result.from.userId, envelope.createdAt)
  }

  /** New or changed conversations (someone added us, someone left). */
  private async refreshConversations() {
    const server = await apiFetch<{ conversations: ServerConversation[]; users: User[] }>("/conversations")
    for (const user of server.users) {
      this.names.set(user.id, user.displayName)
      this.emit({ type: "user.upserted", user })
    }
    const ids = new Set(server.conversations.map((c) => c.id))
    for (const conversation of server.conversations) {
      this.conversations.set(conversation.id, conversation)
      if (!this.local.has(conversation.id)) await this.saveChat(conversation)
      else if (!this.localFor(conversation).hidden) this.emit({ type: "chat.upserted", chat: this.toChat(conversation) })
    }
    for (const id of [...this.conversations.keys()]) {
      if (!ids.has(id)) {
        this.conversations.delete(id)
        this.emit({ type: "chat.removed", chatId: id })
      }
    }
  }

  /** Applies one decrypted, signature-checked message from `senderId`. */
  private async apply(conversation: ServerConversation, inner: Inner, senderId: string, serverTime: string): Promise<string | undefined> {
    const chatId = conversation.id
    const local = this.localFor(conversation)
    const list = this.messages.get(chatId) ?? []
    // Never trust a sender's clock more than the server's.
    const at = new Date(Math.min(Date.parse(inner.at) || Date.now(), Date.parse(serverTime), Date.now())).toISOString()
    const update = async (message: Message) => {
      this.messages.set(chatId, list.map((m) => (m.id === message.id ? message : m)))
      await this.saveMessages(chatId)
      this.emit({ type: "message.updated", message })
    }

    switch (inner.k) {
      case "msg": {
        if (list.some((m) => m.id === inner.id)) return
        const message: Message = {
          id: inner.id,
          clientId: inner.id,
          chatId,
          authorId: senderId,
          body: String(inner.text).slice(0, MAX_TEXT),
          createdAt: at,
          replyToId: inner.replyTo,
          reactions: [],
          status: "sent",
          expiresAt: this.expiry(at, inner.ttl),
        }
        this.messages.set(chatId, sortByTime([...list, message]))
        local.hidden = false
        await this.saveMessages(chatId)
        // Chat first (with the new unread count), then the message: if this chat is open,
        // the store reacts to the message by marking the chat read.
        await this.saveChat(conversation)
        this.emit({ type: "message.created", message })
        this.stopTyping(chatId, senderId) // they sent it, so they stopped typing
        return senderId === this.userId ? undefined : at
      }
      case "edit":
      case "del": {
        const target = list.find((m) => m.id === inner.id)
        if (!target || target.authorId !== senderId || target.deletedAt) return // only the author may change it
        await update(
          inner.k === "edit"
            ? { ...target, body: String(inner.text).slice(0, MAX_TEXT), editedAt: at }
            : { ...target, body: "", deletedAt: at, reactions: [] },
        )
        return
      }
      case "react": {
        const target = list.find((m) => m.id === inner.id)
        if (!target || target.deletedAt) return
        const others = target.reactions.map((r) => (r.emoji === inner.emoji ? { ...r, userIds: r.userIds.filter((id) => id !== senderId) } : r))
        const withMine = inner.on
          ? others.some((r) => r.emoji === inner.emoji)
            ? others.map((r) => (r.emoji === inner.emoji ? { ...r, userIds: [...r.userIds, senderId] } : r))
            : [...others, { emoji: String(inner.emoji).slice(0, 16), userIds: [senderId] }]
          : others
        await update({ ...target, reactions: withMine.filter((r) => r.userIds.length > 0) })
        return
      }
      case "read": {
        if (senderId === this.userId) {
          // My other device read the chat: keep the unread count in sync.
          if (inner.upTo > local.lastReadAt) local.lastReadAt = inner.upTo
        } else {
          local.readBy[senderId] = inner.upTo > (local.readBy[senderId] ?? "") ? inner.upTo : local.readBy[senderId]!
          this.updateTicks(conversation)
        }
        await this.saveChat(conversation)
        return
      }
      case "recv": {
        if (senderId === this.userId) return
        local.deliveredBy ??= {}
        if (inner.upTo > (local.deliveredBy[senderId] ?? "")) local.deliveredBy[senderId] = inner.upTo
        this.updateTicks(conversation)
        await cryptoCall("historySaveChat", this.userId, local)
        return
      }
      case "typing":
        return // typing only counts when it comes over the socket
      case "timer": {
        // In groups only the owner changes it; in direct chats either person can.
        if (conversation.kind === "group" && conversation.ownerId !== senderId) return
        local.timerSeconds = validTimer(inner.seconds)
        const who = this.nameOf(senderId)
        await this.addSystemMessage(
          conversation,
          local.timerSeconds ? `${who} turned on disappearing messages (${timerLabel(local.timerSeconds)})` : `${who} turned off disappearing messages`,
          senderId,
          at,
        )
        await this.saveChat(conversation)
        return
      }
      case "meta": {
        if (conversation.kind !== "group" || conversation.ownerId !== senderId) return
        local.title = String(inner.title).slice(0, 60)
        local.avatarColor = GROUP_COLORS.includes(inner.color) ? inner.color : "orange"
        if (inner.created && !list.some((m) => m.id === `sys_${chatId}_created`)) {
          const message: Message = { id: `sys_${chatId}_created`, chatId, authorId: senderId, body: `${this.nameOf(senderId)} created the group “${local.title}”`, createdAt: at, reactions: [], status: "sent", system: true }
          this.messages.set(chatId, sortByTime([...list, message]))
          await this.saveMessages(chatId)
          this.emit({ type: "message.created", message })
        }
        await this.saveChat(conversation)
        return
      }
    }
  }

  /**
   * WhatsApp-style ticks for my messages: "delivered" once a device of every other member
   * received them, "read" once every other member read them (only if I share receipts too).
   */
  private updateTicks(conversation: ServerConversation) {
    const local = this.localFor(conversation)
    const others = conversation.memberIds.filter((id) => id !== this.userId)
    const reached = (by: Record<string, string> | undefined, m: Message) => others.every((id) => (by?.[id] ?? "") >= m.createdAt)
    const list = this.messages.get(conversation.id) ?? []
    const changes = new Map<string, "delivered" | "read">()
    for (const m of list) {
      if (m.authorId !== this.userId || m.system || m.status === "read") continue
      if (this.readReceipts && reached(local.readBy, m)) changes.set(m.id, "read")
      else if (m.status === "sent" && (reached(local.deliveredBy, m) || reached(local.readBy, m))) changes.set(m.id, "delivered")
    }
    if (changes.size === 0) return
    this.messages.set(conversation.id, list.map((m) => (changes.has(m.id) ? { ...m, status: changes.get(m.id)! } : m)))
    void this.saveMessages(conversation.id)
    for (const status of ["delivered", "read"] as const) {
      const ids = [...changes].filter(([, s]) => s === status).map(([id]) => id)
      if (ids.length) this.emit({ type: "message.status", chatId: conversation.id, messageIds: ids, status })
    }
  }

  private nameOf(userId: string) {
    return userId === this.userId ? "You" : (this.names.get(userId) ?? "Someone")
  }

  private expiry(createdAt: string, ttl: unknown) {
    const seconds = validTimer(ttl)
    return seconds ? new Date(Date.parse(createdAt) + seconds * 1000).toISOString() : undefined
  }

  private async addSystemMessage(conversation: ServerConversation, body: string, authorId: string, at: string) {
    const message: Message = { id: `sys_${crypto.randomUUID()}`, chatId: conversation.id, authorId, body, createdAt: at, reactions: [], status: "sent", system: true }
    this.messages.set(conversation.id, sortByTime([...(this.messages.get(conversation.id) ?? []), message]))
    await this.saveMessages(conversation.id)
    this.emit({ type: "message.created", message })
  }

  /** Deletes expired disappearing messages from this device (every device does the same). */
  private sweep() {
    const now = new Date().toISOString()
    for (const [chatId, list] of this.messages) {
      const expired = list.filter((m) => m.expiresAt && m.expiresAt <= now)
      if (expired.length === 0) continue
      this.messages.set(chatId, list.filter((m) => !expired.includes(m)))
      void this.saveMessages(chatId)
      for (const m of expired) this.emit({ type: "message.removed", chatId, messageId: m.id })
      const conversation = this.conversations.get(chatId)
      if (conversation && !this.localFor(conversation).hidden) this.emit({ type: "chat.upserted", chat: this.toChat(conversation) })
    }
  }

  /** Turns disappearing messages on (seconds) or off (null) for everyone in the chat. */
  setDisappearing(chatId: string, seconds: number | null) {
    return this.exclusive(async () => {
      const conversation = this.conversation(chatId)
      if (conversation.kind === "group" && conversation.ownerId !== this.userId) {
        throw new RelayError("FORBIDDEN", "Only the group owner can change this")
      }
      const inner = await this.send(conversation, { k: "timer", seconds: validTimer(seconds) ?? null })
      await this.apply(conversation, inner, this.userId, inner.at)
      return this.toChat(conversation)
    })
  }

  // ---------- typing (encrypted, over the socket, never stored) ----------

  /** Called while I type. Throttled; "stopped" is sent once. */
  setTyping(chatId: string, isTyping: boolean) {
    const conversation = this.conversations.get(chatId)
    if (!conversation || !this.sendSignal) return
    const last = this.typingSentAt.get(chatId) ?? 0
    if (isTyping && Date.now() - last < TYPING_SEND_MS) return
    if (!isTyping && last === 0) return
    this.typingSentAt.set(chatId, isTyping ? Date.now() : 0)
    void this.exclusive(async () => {
      if (!(await cryptoCall("mlsHas", this.userId, conversation.groupId))) return
      const inner: Inner = { k: "typing", on: isTyping, v: 1, from: { u: this.userId, d: await this.myDeviceId() }, at: now() }
      const payload = await cryptoCall("mlsEncrypt", this.userId, conversation.groupId, JSON.stringify(inner))
      this.sendSignal?.(conversation.id, payload)
    }).catch(() => undefined)
  }

  /** A typing signal pushed by the socket: decrypt, check the sender, show or hide. */
  receiveTyping(conversationId: string, payload: string) {
    const conversation = this.conversations.get(conversationId)
    if (!conversation) return
    void this.exclusive(async () => {
      const result = await cryptoCall("mlsProcess", this.userId, conversation.groupId, payload)
      if (result.type !== "message" || result.from.userId === this.userId) return
      const inner = JSON.parse(result.payload) as Inner
      if (inner.k !== "typing") return
      if (inner.on) this.startTyping(conversationId, result.from.userId)
      else this.stopTyping(conversationId, result.from.userId)
    }).catch(() => undefined)
  }

  private startTyping(chatId: string, userId: string) {
    const key = `${chatId}:${userId}`
    clearTimeout(this.typingTimers.get(key))
    this.emit({ type: "typing", chatId, userId, isTyping: true })
    this.typingTimers.set(key, setTimeout(() => this.stopTyping(chatId, userId), TYPING_SHOW_MS))
  }

  private stopTyping(chatId: string, userId: string) {
    const key = `${chatId}:${userId}`
    if (!this.typingTimers.has(key)) return
    clearTimeout(this.typingTimers.get(key))
    this.typingTimers.delete(key)
    this.emit({ type: "typing", chatId, userId, isTyping: false })
  }

  // ---------- sending ----------

  private async myDeviceId() {
    if (!this.deviceId) {
      const device = await cryptoCall("getDevice", this.userId)
      if (!device?.deviceId) throw new RelayError("FORBIDDEN", "Encryption keys are still being set up on this browser")
      this.deviceId = device.deviceId
    }
    return this.deviceId
  }

  /** Encrypts and sends one Inner message to every other device in the conversation. */
  private async send(conversation: ServerConversation, content: Content) {
    await this.syncDevices(conversation)
    const inner: Inner = { ...content, v: 1, from: { u: this.userId, d: await this.myDeviceId() }, at: now() }
    const payload = await cryptoCall("mlsEncrypt", this.userId, conversation.groupId, JSON.stringify(inner))
    await apiFetch(`/conversations/${conversation.id}/messages`, { method: "POST", json: { payload } })
    return inner
  }

  /**
   * Keeps the MLS group equal to the members' current devices: adds new devices (with a
   * Welcome) and removes revoked ones, in one commit. If someone else committed first
   * (409), process their commit and try once more.
   */
  private async syncDevices(conversation: ServerConversation, retried = false): Promise<void> {
    if (!(await cryptoCall("mlsHas", this.userId, conversation.groupId))) {
      throw new RelayError("FORBIDDEN", "This device hasn't been added to this chat yet. It will be once someone in the chat sends a message.")
    }
    const info = await apiFetch<{ desired: Array<{ userId: string; deviceId: string }>; inGroup: string[] }>(`/conversations/${conversation.id}/devices`)
    const members = await cryptoCall("mlsMembers", this.userId, conversation.groupId)
    const myDevice = await this.myDeviceId()
    const inTree = new Set(members.map((m) => m.deviceId))
    const desired = new Set(info.desired.map((d) => d.deviceId))
    const missing = info.desired.filter((d) => !inTree.has(d.deviceId) && !info.inGroup.includes(d.deviceId))
    const extra = members.filter((m) => !desired.has(m.deviceId) && m.deviceId !== myDevice)
    if (missing.length === 0 && extra.length === 0) return

    const claimed: Array<{ deviceId: string; keyPackage: string }> = []
    for (const userId of new Set(missing.map((d) => d.userId))) {
      const deviceIds = missing.filter((d) => d.userId === userId).map((d) => d.deviceId)
      claimed.push(...(await apiFetch<typeof claimed>(`/users/${userId}/key-packages/claim`, { method: "POST", json: { deviceIds } })))
    }
    if (claimed.length === 0 && extra.length === 0) return
    const prepared = await cryptoCall("mlsPrepareCommit", this.userId, conversation.groupId, claimed.map((c) => c.keyPackage), extra.map((m) => m.leafIndex))
    try {
      const result = await apiFetch<{ epoch: number }>(`/conversations/${conversation.id}/commits`, {
        method: "POST",
        json: {
          epoch: prepared.epoch,
          commit: prepared.commit,
          welcome: prepared.welcome,
          added: claimed.map((c) => c.deviceId),
          removed: extra.map((m) => m.deviceId).filter((id) => info.inGroup.includes(id)),
        },
      })
      await cryptoCall("mlsFinishCommit", this.userId, conversation.groupId, true)
      conversation.epoch = result.epoch
    } catch (error) {
      await cryptoCall("mlsFinishCommit", this.userId, conversation.groupId, false)
      if (error instanceof ApiError && error.status === 409 && !retried) {
        await this.receive()
        return this.syncDevices(conversation, true)
      }
      throw error
    }
  }

  // ---------- RelayClient operations ----------

  sendMessage(chatId: string, body: string, clientId: string, replyToId?: string) {
    this.typingSentAt.delete(chatId) // the message itself ends my typing indicator
    return this.exclusive(async () => {
      const conversation = this.conversation(chatId)
      const text = body.trim().slice(0, MAX_TEXT)
      const ttl = this.localFor(conversation).timerSeconds
      const inner = await this.send(conversation, { k: "msg", id: clientId, text, replyTo: replyToId, ttl })
      const message: Message = { id: clientId, clientId, chatId, authorId: this.userId, body: text, createdAt: inner.at, replyToId, reactions: [], status: "sent", expiresAt: this.expiry(inner.at, ttl) }
      this.messages.set(chatId, sortByTime([...(this.messages.get(chatId) ?? []), message]))
      this.localFor(conversation).hidden = false
      await this.saveMessages(chatId)
      this.emit({ type: "message.created", message })
      await this.saveChat(conversation)
      return message
    })
  }

  private changeOwn(messageId: string, content: (message: Message) => Content) {
    return this.exclusive(async () => {
      const { chatId, message } = this.findMessage(messageId)
      const conversation = this.conversation(chatId)
      const inner = await this.send(conversation, content(message))
      await this.apply(conversation, inner, this.userId, inner.at)
      return this.findMessage(messageId).message
    })
  }

  editMessage(messageId: string, body: string) {
    return this.changeOwn(messageId, (message) => {
      if (message.authorId !== this.userId) throw new RelayError("FORBIDDEN", "You can only edit your own messages")
      return { k: "edit", id: messageId, text: body.trim() }
    })
  }

  deleteMessage(messageId: string) {
    return this.changeOwn(messageId, (message) => {
      if (message.authorId !== this.userId) throw new RelayError("FORBIDDEN", "You can only delete your own messages")
      return { k: "del", id: messageId }
    })
  }

  toggleReaction(messageId: string, emoji: string) {
    return this.changeOwn(messageId, (message) => ({
      k: "react",
      id: messageId,
      emoji,
      on: !message.reactions.some((r) => r.emoji === emoji && r.userIds.includes(this.userId)),
    }))
  }

  async markRead(chatId: string) {
    const conversation = this.conversations.get(chatId)
    if (!conversation) return
    const local = this.localFor(conversation)
    const last = (this.messages.get(chatId) ?? []).at(-1)?.createdAt ?? now()
    local.lastReadAt = last > local.lastReadAt ? last : local.lastReadAt
    local.manualUnread = false
    await this.saveChat(conversation)
    // Tell the others (and my other devices) — only if I share read receipts.
    if (this.readReceipts) await this.exclusive(() => this.send(conversation, { k: "read", upTo: local.lastReadAt })).catch(() => undefined)
  }

  async updateChatFlags(chatId: string, flags: Partial<Pick<Chat, "pinned" | "muted" | "archived">>) {
    const conversation = this.conversation(chatId)
    Object.assign(this.localFor(conversation), flags)
    await this.saveChat(conversation)
    return this.toChat(conversation)
  }

  async markUnread(chatId: string) {
    const conversation = this.conversation(chatId)
    this.localFor(conversation).manualUnread = true
    await this.saveChat(conversation)
    return this.toChat(conversation)
  }

  async leaveOrDelete(chatId: string) {
    const conversation = this.conversation(chatId)
    if (conversation.kind === "group") {
      await apiFetch(`/conversations/${chatId}/members/me`, { method: "DELETE" })
      this.conversations.delete(chatId)
      await cryptoCall("mlsDrop", this.userId, conversation.groupId)
      await cryptoCall("historyDropChat", this.userId, chatId)
      this.local.delete(chatId)
    } else {
      // A direct chat is only deleted here: history gone, hidden until a new message.
      this.localFor(conversation).hidden = true
      this.messages.set(chatId, [])
      await this.saveMessages(chatId)
      await this.saveChat(conversation, false)
    }
    this.emit({ type: "chat.removed", chatId })
  }

  async openDirect(userId: string): Promise<Chat> {
    const existing = [...this.conversations.values()].find((c) => c.kind === "direct" && c.memberIds.includes(userId))
    if (existing) {
      this.localFor(existing).hidden = false
      await this.saveChat(existing)
      return this.toChat(existing)
    }
    return this.exclusive(() => this.create("direct", [userId]))
  }

  createGroup(title: string, memberIds: string[]) {
    return this.exclusive(() => this.create("group", memberIds, title))
  }

  /** Claims KeyPackages for everyone's devices, builds the MLS group, registers the conversation. */
  private async create(kind: "direct" | "group", memberIds: string[], title?: string): Promise<Chat> {
    const myDevice = await this.myDeviceId()
    const claimed: Array<{ deviceId: string; keyPackage: string }> = []
    for (const userId of memberIds) {
      const keyPackages = await apiFetch<typeof claimed>(`/users/${userId}/key-packages/claim`, { method: "POST", json: {} })
      if (keyPackages.length === 0) throw new RelayError("CONFLICT", "This person hasn't opened Relay on any device since encryption was added")
      claimed.push(...keyPackages)
    }
    // My other devices join too.
    const own = await apiFetch<Array<{ id: string }>>("/devices")
    const otherDevices = own.map((d) => d.id).filter((id) => id !== myDevice)
    if (otherDevices.length) {
      claimed.push(...(await apiFetch<typeof claimed>(`/users/${this.userId}/key-packages/claim`, { method: "POST", json: { deviceIds: otherDevices } })))
    }

    const groupId = toBase64url(crypto.getRandomValues(new Uint8Array(16)))
    const { epoch, welcome } = await cryptoCall("mlsCreate", this.userId, groupId, claimed.map((c) => c.keyPackage))
    let conversation: ServerConversation
    try {
      conversation = await apiFetch<ServerConversation>("/conversations", {
        method: "POST",
        json: { kind, memberIds, groupId, epoch, welcome, deviceIds: claimed.map((c) => c.deviceId) },
      })
    } catch (error) {
      await cryptoCall("mlsDrop", this.userId, groupId)
      const existingId = error instanceof ApiError && error.status === 409 ? (error.data as { conversationId?: string } | null)?.conversationId : undefined
      if (!existingId) throw error
      // The other person started this chat at the same moment: use theirs (its Welcome is on the way).
      await this.receive()
      await this.refreshConversations()
      return this.toChat(this.conversation(existingId))
    }
    this.conversations.set(conversation.id, conversation)
    if (kind === "group" && title) {
      const local = this.localFor(conversation)
      local.title = title.trim().slice(0, 60)
      local.avatarColor = GROUP_COLORS[Math.floor(Math.random() * GROUP_COLORS.length)]
      const inner = await this.send(conversation, { k: "meta", title: local.title, color: local.avatarColor, created: true })
      await this.apply(conversation, inner, this.userId, inner.at)
    }
    await this.saveChat(conversation, false)
    return this.toChat(conversation)
  }
}
