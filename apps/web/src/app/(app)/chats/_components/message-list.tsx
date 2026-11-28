"use client"

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ArrowDownIcon } from "lucide-react"
import { CountBadge } from "@/components/relay/count-badge"
import { UserAvatar } from "@/components/relay/user-avatar"
import { useRelayStore } from "@/stores/relay-store"
import { useSettingsStore } from "@/stores/settings-store"
import { formatDayLabel, isSameDay } from "@/lib/format"
import { typingLabel } from "@/lib/relay/selectors"
import { cn } from "@/lib/utils"
import type { Chat, Message } from "@/lib/relay/types"
import { MessageRow, type MessageHandlers } from "./message-row"

const EMPTY: Message[] = []
const NO_TYPING: string[] = []
const CLUSTER_GAP_MS = 5 * 60_000
const AWAY_FROM_BOTTOM_PX = 160

function clusters(prev: Message | undefined, current: Message) {
  if (!prev || prev.system || current.system) return false
  if (prev.authorId !== current.authorId) return false
  if (!isSameDay(prev.createdAt, current.createdAt)) return false
  return new Date(current.createdAt).getTime() - new Date(prev.createdAt).getTime() < CLUSTER_GAP_MS
}

interface MessageListProps {
  chat: Chat
  handlers: MessageHandlers
  /** First message that was unread when the chat was opened (for the divider). */
  firstUnreadId: string | null
  emptyHint: string
}

export function MessageList({ chat, handlers, firstUnreadId, emptyHint }: MessageListProps) {
  const messages = useRelayStore((s) => s.messages[chat.id] ?? EMPTY)
  const users = useRelayStore((s) => s.users)
  const meId = useRelayStore((s) => s.me?.id ?? "")
  const typing = useRelayStore((s) => s.typing[chat.id] ?? NO_TYPING)
  const wallpaper = useSettingsStore((s) => s.wallpaper)
  const scrollRef = useRef<HTMLDivElement>(null)
  // When the reader scrolls up we remember the newest message they had seen.
  const [seenUntil, setSeenUntil] = useState<string | null>(null)

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages])
  const last = messages[messages.length - 1]
  const isGroup = chat.kind === "group"

  // Sending a message always brings you back to the bottom.
  useEffect(() => {
    if (last?.authorId === meId) scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })
  }, [last?.id, last?.authorId, meId])

  function onScroll() {
    const el = scrollRef.current
    if (!el) return
    const away = Math.abs(el.scrollTop) > AWAY_FROM_BOTTOM_PX
    if (away && !seenUntil) setSeenUntil(last?.createdAt ?? null)
    if (!away && seenUntil) setSeenUntil(null)
  }

  const newBelow = seenUntil
    ? messages.filter((m) => m.createdAt > seenUntil && m.authorId !== meId && !m.system).length
    : 0

  // Stable so memoised rows only re-render when their own message changes.
  const nameOf = useCallback((id: string) => users[id]?.displayName ?? "Unknown", [users])
  const typingText = typingLabel(typing, users, isGroup)

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className={cn("flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain scrollbar-slim", wallpaper ? "chat-wallpaper" : "bg-chat")}
      >
        <div
          role="log"
          aria-label="Messages"
          aria-live="polite"
          aria-relevant="additions"
          className="mx-auto flex w-full max-w-4xl flex-col pt-4 pb-3"
        >
          {messages.length === 0 && (
            <div className="mx-auto my-16 max-w-xs rounded-2xl bg-card/90 px-5 py-4 text-center text-sm text-muted-foreground shadow-sm">
              {emptyHint}
            </div>
          )}
          {messages.map((message, index) => {
            const prev = messages[index - 1]
            const newDay = !prev || !isSameDay(prev.createdAt, message.createdAt)
            const replied = message.replyToId ? byId.get(message.replyToId) : undefined
            return (
              <Fragment key={message.clientId ?? message.id}>
                {newDay && (
                  <div className="sticky top-2 z-10 my-3 flex justify-center">
                    <span className="rounded-full bg-card/95 px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur">
                      {formatDayLabel(message.createdAt)}
                    </span>
                  </div>
                )}
                {message.id === firstUnreadId && (
                  <div className="my-3 flex items-center gap-3 px-4" role="separator" aria-label="Unread messages">
                    <span className="h-px flex-1 bg-primary/40" />
                    <span className="rounded-full bg-primary-soft px-3 py-0.5 text-xs font-semibold text-primary-strong">Unread messages</span>
                    <span className="h-px flex-1 bg-primary/40" />
                  </div>
                )}
                <MessageRow
                  message={message}
                  own={message.authorId === meId}
                  isGroup={isGroup}
                  first={newDay || !clusters(prev, message)}
                  author={users[message.authorId]}
                  replied={replied}
                  repliedAuthor={replied ? (replied.authorId === meId ? "You" : nameOf(replied.authorId)) : undefined}
                  meId={meId}
                  nameOf={nameOf}
                  {...handlers}
                />
              </Fragment>
            )
          })}
          {typingText && <TypingBubble chat={chat} userId={typing[0]} label={typingText} />}
        </div>
      </div>

      {seenUntil && (
        <button
          type="button"
          onClick={() => scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label={newBelow ? `Scroll to latest, ${newBelow} new messages` : "Scroll to latest message"}
          className="absolute end-4 bottom-4 flex size-11 items-center justify-center rounded-full bg-card text-foreground shadow-lg ring-1 ring-border outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowDownIcon className="size-5" />
          <CountBadge count={newBelow} className="absolute -top-2 -right-1" />
        </button>
      )}
    </div>
  )
}

function TypingBubble({ chat, userId, label }: { chat: Chat; userId?: string; label: string }) {
  const user = useRelayStore((s) => (userId ? s.users[userId] : undefined))
  return (
    <div className="mt-2 flex items-end gap-2 px-2 sm:px-4">
      {chat.kind === "group" && <UserAvatar name={user?.displayName ?? "?"} color={user?.avatarColor} size="sm" />}
      <div className="flex h-9 items-center gap-1 rounded-2xl rounded-ss-md bg-bubble-in px-3.5 shadow-[0_1px_0.5px_oklch(0_0_0/0.1)]">
        <span className="sr-only">{label}</span>
        {[0, 150, 300].map((delay) => (
          <span key={delay} aria-hidden className="size-1.5 animate-typing-dot rounded-full bg-muted-foreground" style={{ animationDelay: `${delay}ms` }} />
        ))}
      </div>
    </div>
  )
}
