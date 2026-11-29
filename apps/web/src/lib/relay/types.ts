// Domain types shared by the UI and every RelayClient implementation.
// When the NestJS API exists, its response DTOs should match these shapes.

export type Presence = "online" | "away" | "dnd" | "offline"

/** What the user chooses; "invisible" is shown to others as "offline". */
export type PresencePreference = "online" | "away" | "dnd" | "invisible"

export type AvatarColor = "orange" | "rose" | "violet" | "blue" | "teal" | "green" | "slate"

export interface User {
  id: string
  username: string
  displayName: string
  about: string
  avatarColor: AvatarColor
  presence: Presence
  /** ISO date, or null when hidden by the user's privacy settings. */
  lastSeenAt: string | null
  joinedAt: string
}

export interface Me extends User {
  email: string
  presencePreference: PresencePreference
}

/** Relationship from the current user's point of view (Discord-style friends). */
export type ContactStatus = "friend" | "incoming" | "outgoing" | "blocked"

export interface Contact {
  userId: string
  status: ContactStatus
  since: string
}

export type ChatKind = "direct" | "group"

export interface Chat {
  id: string
  kind: ChatKind
  /** Group chats only; direct chats take the other member's name. */
  title?: string
  avatarColor?: AvatarColor
  memberIds: string[]
  ownerId?: string
  createdAt: string
  lastMessageAt: string
  unreadCount: number
  // per-user flags
  pinned: boolean
  muted: boolean
  archived: boolean
  /** Disappearing messages timer for new messages, in seconds (undefined = off). */
  disappearingSeconds?: number
}

/** The timers the app offers (seconds). */
export const DISAPPEARING_OPTIONS = [3600, 86_400, 604_800] as const

/** Delivery state of messages sent by the current user (WhatsApp ticks). */
export type DeliveryStatus = "sending" | "sent" | "delivered" | "read" | "failed"

export interface Reaction {
  emoji: string
  userIds: string[]
}

export interface Message {
  id: string
  chatId: string
  authorId: string
  body: string
  createdAt: string
  editedAt?: string
  deletedAt?: string
  replyToId?: string
  reactions: Reaction[]
  status: DeliveryStatus
  /** Client-generated id that links an optimistic message to the saved one. */
  clientId?: string
  /** System messages ("Sara created the group"). */
  system?: boolean
  /** Disappearing message: every device deletes it at this time. */
  expiresAt?: string
}

export type Audience = "everyone" | "contacts" | "nobody"

/** Stored on the server: other people's apps must respect them. */
export interface PrivacySettings {
  readReceipts: boolean
  lastSeen: Audience
  contactRequests: "everyone" | "nobody"
}

export interface Bootstrap {
  me: Me
  privacy: PrivacySettings
  users: User[]
  contacts: Contact[]
  chats: Chat[]
  messages: Message[]
}

export type ProfilePatch = Partial<Pick<Me, "displayName" | "username" | "about" | "avatarColor">>
