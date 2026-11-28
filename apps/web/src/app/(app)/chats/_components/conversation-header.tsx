"use client"

import Link from "next/link"
import { ArrowLeftIcon, InfoIcon, MoreVerticalIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { UserAvatar } from "@/components/relay/user-avatar"
import { presenceLine } from "@/components/relay/user-profile-panel"
import { useChatIdentity } from "@/hooks/use-relay"
import { useRelayStore } from "@/stores/relay-store"
import { firstName, typingLabel } from "@/lib/relay/selectors"
import type { Chat } from "@/lib/relay/types"
import { ChatActionsMenu } from "./chat-actions-menu"

const NO_TYPING: string[] = []

export function ConversationHeader({ chat, onOpenInfo }: { chat: Chat; onOpenInfo(): void }) {
  const identity = useChatIdentity(chat)
  const users = useRelayStore((s) => s.users)
  const meId = useRelayStore((s) => s.me?.id)
  const typing = useRelayStore((s) => s.typing[chat.id] ?? NO_TYPING)
  const blocked = useRelayStore((s) => (identity?.peer ? s.contacts[identity.peer.id]?.status === "blocked" : false))
  if (!identity) return null

  const typingText = typingLabel(typing, users, identity.isGroup)
  const subtitle = typingText
    ? typingText
    : identity.isGroup
      ? chat.memberIds
          .map((id) => (id === meId ? "You" : firstName(users[id])))
          .sort((a, b) => (a === "You" ? 1 : b === "You" ? -1 : a.localeCompare(b)))
          .join(", ")
      : blocked
        ? "Blocked"
        : identity.peer
          ? presenceLine(identity.peer)
          : ""

  return (
    <header className="flex h-16 shrink-0 items-center gap-2 border-b bg-background/95 px-2 backdrop-blur sm:px-4">
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label="Back to chats"
        className="rounded-full md:hidden"
        render={<Link href="/chats" />}
        nativeButton={false}
      >
        <ArrowLeftIcon className="size-5" />
      </Button>
      <button
        type="button"
        onClick={onOpenInfo}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1.5 py-1 text-start outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <UserAvatar
          name={identity.title}
          color={identity.color}
          group={identity.isGroup}
          presence={!blocked && identity.peer ? identity.peer.presence : undefined}
        />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{identity.title}</span>
          <span
            className={typingText ? "block truncate text-xs font-medium text-primary-strong" : "block truncate text-xs text-muted-foreground"}
            aria-live="polite"
          >
            {subtitle}
          </span>
        </span>
      </button>
      <Tooltip>
        <TooltipTrigger render={<Button variant="ghost" size="icon-lg" aria-label="Chat info" className="rounded-full" onClick={onOpenInfo} />}>
          <InfoIcon className="size-5" />
        </TooltipTrigger>
        <TooltipContent>{identity.isGroup ? "Group info" : "Contact info"}</TooltipContent>
      </Tooltip>
      <ChatActionsMenu
        chat={chat}
        title={identity.title}
        trigger={
          <Button variant="ghost" size="icon-lg" aria-label="Chat options" className="rounded-full">
            <MoreVerticalIcon className="size-5" />
          </Button>
        }
      />
    </header>
  )
}
