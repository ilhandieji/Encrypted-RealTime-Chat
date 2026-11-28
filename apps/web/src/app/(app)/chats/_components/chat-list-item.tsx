"use client"

import { memo } from "react"
import Link from "next/link"
import { BellOffIcon, ChevronDownIcon, PinIcon } from "lucide-react"
import { CountBadge } from "@/components/relay/count-badge"
import { DeliveryStatus } from "@/components/relay/delivery-status"
import { UserAvatar } from "@/components/relay/user-avatar"
import { useChatIdentity } from "@/hooks/use-relay"
import { useRelayStore } from "@/stores/relay-store"
import { formatListTime } from "@/lib/format"
import { firstName, lastVisibleMessage, messagePreviewText, typingLabel } from "@/lib/relay/selectors"
import { cn } from "@/lib/utils"
import type { Chat } from "@/lib/relay/types"
import { ChatActionsMenu } from "./chat-actions-menu"

const EMPTY: never[] = []

function Preview({ chat, isActive }: { chat: Chat; isActive: boolean }) {
  const meId = useRelayStore((s) => s.me?.id)
  const users = useRelayStore((s) => s.users)
  const last = useRelayStore((s) => lastVisibleMessage(s.messages[chat.id]))
  const typing = useRelayStore((s) => s.typing[chat.id] ?? EMPTY)
  const draft = useRelayStore((s) => s.drafts[chat.id])

  const typingText = typingLabel(typing, users, chat.kind === "group")
  if (typingText) return <span className="truncate font-medium text-primary-strong">{typingText}</span>
  if (draft && !isActive) {
    return (
      <span className="truncate">
        <span className="font-medium text-primary-strong">Draft: </span>
        {draft}
      </span>
    )
  }
  if (!last) return <span className="truncate italic">No messages yet</span>

  const own = last.authorId === meId
  const author = chat.kind === "group" && !own && !last.system ? `${firstName(users[last.authorId])}: ` : ""
  return (
    <span className={cn("flex min-w-0 items-center gap-1", last.deletedAt && "italic")}>
      {own && !last.system && !last.deletedAt && <DeliveryStatus status={last.status} />}
      <span className="truncate">
        {author}
        {messagePreviewText(last)}
      </span>
    </span>
  )
}

export const ChatListItem = memo(function ChatListItem({ chat, isActive }: { chat: Chat; isActive: boolean }) {
  const identity = useChatIdentity(chat)
  if (!identity) return null
  const unread = chat.unreadCount > 0

  return (
    <li className="group/row relative">
      <Link
        href={`/chats/${chat.id}`}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-xl px-3 py-2.5 outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          isActive && "bg-primary-soft hover:bg-primary-soft",
        )}
      >
        <UserAvatar
          name={identity.title}
          color={identity.color}
          size="lg"
          group={identity.isGroup}
          presence={identity.peer?.presence === "online" ? "online" : undefined}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className={cn("min-w-0 flex-1 truncate text-[0.9375rem] font-medium", unread && "font-semibold")}>
              {identity.title}
            </span>
            <span className={cn("shrink-0 text-xs tabular-nums text-muted-foreground", unread && !chat.muted && "font-semibold text-primary-strong")}>
              {formatListTime(chat.lastMessageAt)}
            </span>
          </span>
          <span className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
            <span className="min-w-0 flex-1">
              <Preview chat={chat} isActive={isActive} />
            </span>
            <span className="flex shrink-0 items-center gap-1.5 transition-opacity group-hover/row:opacity-0 group-focus-within/row:opacity-0 pointer-coarse:opacity-100!">
              {chat.muted && <BellOffIcon aria-label="Muted" className="size-3.5" />}
              {chat.pinned && <PinIcon aria-label="Pinned" className="size-3.5 rotate-45" />}
              <CountBadge count={chat.unreadCount} muted={chat.muted} />
            </span>
          </span>
        </span>
      </Link>
      <ChatActionsMenu
        chat={chat}
        title={identity.title}
        trigger={
          <button
            type="button"
            aria-label={`Options for ${identity.title}`}
            className="absolute end-3 bottom-2.5 flex size-7 items-center justify-center rounded-full bg-card text-muted-foreground opacity-0 shadow-sm ring-1 ring-border transition-opacity outline-none group-hover/row:opacity-100 group-focus-within/row:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring data-popup-open:opacity-100 pointer-coarse:hidden"
          >
            <ChevronDownIcon className="size-4" />
          </button>
        }
      />
    </li>
  )
})
