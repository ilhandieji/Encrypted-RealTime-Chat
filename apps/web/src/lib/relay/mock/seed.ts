import type { Chat, Contact, ContactStatus, Me, Message, User } from "../types"

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const ago = (now: number, minutes: number) => new Date(now - minutes * MINUTE).toISOString()

type UserSeed = Omit<User, "lastSeenAt" | "joinedAt"> & { lastSeenMin: number; joinedDays: number }

const ME_ID = "u_me"

const USERS: UserSeed[] = [
  { id: "u_sara", username: "sara.kim", displayName: "Sara Kim", about: "Product designer · coffee first", avatarColor: "rose", presence: "online", lastSeenMin: 0, joinedDays: 420 },
  { id: "u_omar", username: "omar", displayName: "Omar Haddad", about: "Backend things. Ask me about Postgres.", avatarColor: "blue", presence: "online", lastSeenMin: 0, joinedDays: 380 },
  { id: "u_lena", username: "lena.f", displayName: "Lena Fischer", about: "Climbing, film photography, tea.", avatarColor: "teal", presence: "away", lastSeenMin: 12, joinedDays: 300 },
  { id: "u_diego", username: "diego", displayName: "Diego Santos", about: "Weekend hiker", avatarColor: "green", presence: "offline", lastSeenMin: 95, joinedDays: 260 },
  { id: "u_priya", username: "priya.n", displayName: "Priya Nair", about: "PM @ Relay. Calendar is open.", avatarColor: "violet", presence: "dnd", lastSeenMin: 3, joinedDays: 210 },
  { id: "u_noah", username: "noahw", displayName: "Noah Williams", about: "Frontend · TypeScript enjoyer", avatarColor: "orange", presence: "online", lastSeenMin: 0, joinedDays: 150 },
  { id: "u_kenji", username: "kenji", displayName: "Kenji Sato", about: "", avatarColor: "slate", presence: "offline", lastSeenMin: 60 * 26, joinedDays: 120 },
  { id: "u_ava", username: "ava.t", displayName: "Ava Thompson", about: "Hi! We met at the meetup.", avatarColor: "teal", presence: "online", lastSeenMin: 0, joinedDays: 30 },
  { id: "u_leo", username: "leo.m", displayName: "Leo Martin", about: "Music & synths", avatarColor: "blue", presence: "offline", lastSeenMin: 300, joinedDays: 75 },
  { id: "u_max", username: "max_t", displayName: "Max Turner", about: "", avatarColor: "slate", presence: "offline", lastSeenMin: 60 * 72, joinedDays: 500 },
]

/** People who exist on Relay but are not related to you yet — try adding them by username. */
const DIRECTORY: UserSeed[] = [
  { id: "u_julia", username: "julia", displayName: "Julia Costa", about: "Illustrator", avatarColor: "rose", presence: "online", lastSeenMin: 0, joinedDays: 90 },
  { id: "u_ethan", username: "ethan", displayName: "Ethan Brooks", about: "Runner, reader", avatarColor: "green", presence: "away", lastSeenMin: 8, joinedDays: 60 },
  { id: "u_mina", username: "mina", displayName: "Mina Rahimi", about: "Data & dashboards", avatarColor: "violet", presence: "online", lastSeenMin: 0, joinedDays: 45 },
]

const CONTACTS: Array<[string, ContactStatus, number]> = [
  ["u_sara", "friend", 400],
  ["u_omar", "friend", 370],
  ["u_lena", "friend", 290],
  ["u_diego", "friend", 250],
  ["u_priya", "friend", 200],
  ["u_noah", "friend", 140],
  ["u_kenji", "friend", 110],
  ["u_ava", "incoming", 0.1],
  ["u_leo", "outgoing", 1],
  ["u_max", "blocked", 40],
]

type Line = [author: string, minutesAgo: number, body: string, extra?: Partial<Message>]

interface ChatSeed {
  chat: Omit<Chat, "lastMessageAt" | "createdAt"> & { createdDays: number }
  lines: Line[]
}

const H = 60
const D = 24 * H

const CHATS: ChatSeed[] = [
  {
    chat: { id: "c_sara", kind: "direct", memberIds: [ME_ID, "u_sara"], unreadCount: 2, pinned: true, muted: false, archived: false, createdDays: 300 },
    lines: [
      ["u_sara", 2 * D + 40, "Did you get a chance to look at the onboarding flow?"],
      [ME_ID, 2 * D + 22, "Yes! The second screen feels a bit crowded."],
      [ME_ID, 2 * D + 21, "Maybe we move the privacy toggles to a later step?"],
      ["u_sara", 2 * D + 5, "Good call. I'll try a version with a progress bar too."],
      ["u_sara", D + 3 * H, "New version is up, link in the design channel"],
      [ME_ID, D + 2 * H + 40, "Looks so much cleaner 👏", { reactions: [{ emoji: "❤️", userIds: ["u_sara"] }] }],
      ["u_sara", 48, "Lunch tomorrow?"],
      [ME_ID, 45, "Sure, the usual place at 12:30?"],
      ["u_sara", 6, "Perfect"],
      ["u_sara", 5, "Also bring the printed mockups if you can", { replyToId: "m_c_sara_7" }],
    ],
  },
  {
    chat: { id: "c_product", kind: "group", title: "Product Team", avatarColor: "violet", memberIds: [ME_ID, "u_omar", "u_priya", "u_noah", "u_kenji"], ownerId: "u_priya", unreadCount: 4, pinned: true, muted: false, archived: false, createdDays: 200 },
    lines: [
      ["u_priya", 6 * D, "Priya created the group “Product Team”", { system: true }],
      ["u_priya", 6 * D - 10, "Kickoff notes are in the doc. Please add your estimates by Friday."],
      ["u_omar", 5 * D + 3 * H, "Added backend estimates. The realtime gateway is the big unknown."],
      ["u_noah", 5 * D + 2 * H, "Frontend estimates are in too"],
      [ME_ID, 4 * D + 6 * H, "I'll pair with Omar on the Socket.IO part"],
      ["u_omar", 4 * D + 5 * H, "🙌", { reactions: [{ emoji: "👍", userIds: [ME_ID, "u_priya"] }] }],
      ["u_kenji", 3 * D + 2 * H, "Staging is down for maintenance tonight from 22:00"],
      ["u_priya", 2 * D + 7 * H, "Reminder: demo on Thursday"],
      [ME_ID, 2 * D + 6 * H, "Slides are ready"],
      ["u_noah", D + 5 * H, "Pushed the new message list, scroll performance is much better"],
      ["u_omar", D + 4 * H, "Nice, virtualised?"],
      ["u_noah", D + 4 * H - 5, "Not yet, just content-visibility for now"],
      ["u_priya", 3 * H, "Can everyone join a quick sync at 4?"],
      ["u_omar", 2 * H + 40, "Yes"],
      ["u_noah", 2 * H + 30, "I'll be 5 minutes late"],
      ["u_priya", 35, "Thanks all. Summary: ship read receipts first, typing indicators next."],
      ["u_omar", 20, "I'll write the event contract tonight"],
    ],
  },
  {
    chat: { id: "c_omar", kind: "direct", memberIds: [ME_ID, "u_omar"], unreadCount: 0, pinned: false, muted: false, archived: false, createdDays: 250 },
    lines: [
      ["u_omar", 3 * D, "Do you prefer cursor or offset pagination for messages?"],
      [ME_ID, 3 * D - 15, "Cursor, definitely. Offset breaks when new messages arrive."],
      ["u_omar", 3 * D - 20, "Agreed. createdAt + id as the cursor then"],
      [ME_ID, 5 * H, "Can you review my PR when you have a minute?"],
      ["u_omar", 4 * H + 30, "On it"],
      ["u_omar", 4 * H, "Left two small comments, otherwise approved ✅"],
      [ME_ID, 3 * H + 50, "Thanks!"],
    ],
  },
  {
    chat: { id: "c_hike", kind: "group", title: "Weekend Hike", avatarColor: "green", memberIds: [ME_ID, "u_sara", "u_diego", "u_lena"], ownerId: "u_diego", unreadCount: 0, pinned: false, muted: false, archived: false, createdDays: 40 },
    lines: [
      ["u_diego", 5 * D, "Diego created the group “Weekend Hike”", { system: true }],
      ["u_diego", 5 * D - 3, "Saturday, 8am at the north trailhead?"],
      ["u_lena", 5 * D - 60, "I'm in"],
      ["u_sara", 4 * D, "Me too, I'll bring snacks"],
      [ME_ID, 4 * D - 30, "Count me in. Weather looks good"],
      ["u_diego", D + 7 * H, "Forecast changed, light rain in the morning"],
      ["u_lena", D + 6 * H, "Let's start at 10 instead?"],
      [ME_ID, D + 6 * H - 10, "Works for me"],
      ["u_diego", 22 * H, "10am it is 🌧️"],
    ],
  },
  {
    chat: { id: "c_lena", kind: "direct", memberIds: [ME_ID, "u_lena"], unreadCount: 0, pinned: false, muted: false, archived: false, createdDays: 200 },
    lines: [
      ["u_lena", 6 * D, "I developed the film from the trip!"],
      [ME_ID, 6 * D - 30, "Can't wait to see them"],
      ["u_lena", 2 * D, "Scanning them this weekend"],
      [ME_ID, 26 * H, "The one at the lake is my favourite"],
    ],
  },
  {
    chat: { id: "c_diego", kind: "direct", memberIds: [ME_ID, "u_diego"], unreadCount: 1, pinned: false, muted: true, archived: false, createdDays: 150 },
    lines: [
      [ME_ID, 4 * D, "Do you still have the spare tent?"],
      ["u_diego", 4 * D - 50, "Yes, it's yours for the weekend"],
      ["u_diego", 9 * H, "Don't forget to return the tent pegs 😄"],
    ],
  },
  {
    chat: { id: "c_priya", kind: "direct", memberIds: [ME_ID, "u_priya"], unreadCount: 0, pinned: false, muted: false, archived: false, createdDays: 100 },
    lines: [
      ["u_priya", 2 * D + 2 * H, "Can you own the notifications settings page?"],
      [ME_ID, 2 * D + H, "Sure. Mute per chat + global toggles?"],
      ["u_priya", 2 * D + 50, "Exactly. Keep it simple for v1"],
    ],
  },
  {
    chat: { id: "c_kenji", kind: "direct", memberIds: [ME_ID, "u_kenji"], unreadCount: 0, pinned: false, muted: false, archived: true, createdDays: 90 },
    lines: [
      ["u_kenji", 9 * D, "Server migration finished"],
      [ME_ID, 9 * D - 5, "Great work!"],
    ],
  },
]

function toUser(seed: UserSeed, now: number): User {
  const { lastSeenMin, joinedDays, ...user } = seed
  return { ...user, lastSeenAt: ago(now, lastSeenMin), joinedAt: new Date(now - joinedDays * DAY).toISOString() }
}

interface SeedData {
  me: Me
  users: User[]
  directory: User[]
  contacts: Contact[]
  chats: Chat[]
  messages: Message[]
}

export function createSeed(now = Date.now()): SeedData {
  const me: Me = {
    id: ME_ID,
    username: "alex",
    displayName: "Alex Rivera",
    about: "Building Relay ✨",
    avatarColor: "orange",
    presence: "online",
    presencePreference: "online",
    lastSeenAt: new Date(now).toISOString(),
    joinedAt: new Date(now - 500 * DAY).toISOString(),
    email: "alex@relay.local",
  }

  const messages: Message[] = []
  const chats: Chat[] = CHATS.map(({ chat, lines }) => {
    const { createdDays, ...rest } = chat
    lines.forEach(([authorId, minutes, body, extra], index) => {
      const own = authorId === ME_ID
      messages.push({
        id: `m_${chat.id}_${index}`,
        chatId: chat.id,
        authorId,
        body,
        createdAt: ago(now, minutes),
        reactions: [],
        // Older own messages are read; the most recent ones may still be "delivered".
        status: own ? (minutes > 60 ? "read" : "delivered") : "read",
        ...extra,
      })
    })
    const last = lines[lines.length - 1]
    return {
      ...rest,
      createdAt: new Date(now - createdDays * DAY).toISOString(),
      lastMessageAt: ago(now, last ? last[1] : createdDays * 24 * 60),
    }
  })

  const contacts: Contact[] = CONTACTS.map(([userId, status, days]) => ({
    userId,
    status,
    since: new Date(now - days * DAY).toISOString(),
  }))

  return {
    me,
    users: USERS.map((u) => toUser(u, now)),
    directory: DIRECTORY.map((u) => toUser(u, now)),
    contacts,
    chats,
    messages,
  }
}
