"use client"

import { memo } from "react"
import {
  BanIcon,
  CopyIcon,
  MoreHorizontalIcon,
  PencilIcon,
  ReplyIcon,
  SmilePlusIcon,
  TimerIcon,
  Trash2Icon,
  type LucideIcon,
} from "lucide-react"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { toast } from "@/components/ui/toast"
import { DeliveryStatus } from "@/components/relay/delivery-status"
import { QuickReactions } from "@/components/relay/emoji-picker"
import { UserAvatar, nameColorClass } from "@/components/relay/user-avatar"
import { formatMessageTime } from "@/lib/format"
import { cn } from "@/lib/utils"
import type { Message, User } from "@/lib/relay/types"

export interface MessageHandlers {
  onReply(message: Message): void
  onEdit(message: Message): void
  onDelete(message: Message): void
  onReact(messageId: string, emoji: string): void
  onJumpTo(messageId: string): void
  onRetry(clientId: string): void
}

interface MessageRowProps extends MessageHandlers {
  message: Message
  own: boolean
  isGroup: boolean
  /** First message of a cluster from the same author. */
  first: boolean
  author?: User
  replied?: Message
  repliedAuthor?: string
  meId: string
  nameOf(userId: string): string
}

interface Action {
  id: string
  label: string
  icon: LucideIcon
  run(): void
  destructive?: boolean
}

function buildActions({ message, own, onReply, onEdit, onDelete }: MessageRowProps): Action[] {
  const settled = message.status !== "sending" && message.status !== "failed"
  if (message.deletedAt || !settled) return []
  const actions: Action[] = [
    { id: "reply", label: "Reply", icon: ReplyIcon, run: () => onReply(message) },
    {
      id: "copy",
      label: "Copy text",
      icon: CopyIcon,
      run: () => {
        void navigator.clipboard?.writeText(message.body)
        toast.add({ title: "Copied to clipboard" })
      },
    },
  ]
  if (own) {
    actions.push({ id: "edit", label: "Edit", icon: PencilIcon, run: () => onEdit(message) })
    actions.push({ id: "delete", label: "Delete", icon: Trash2Icon, run: () => onDelete(message), destructive: true })
  }
  return actions
}

function ReplyQuote({ replied, author, onJump }: { replied?: Message; author?: string; onJump(): void }) {
  if (!replied) {
    return <div className="mb-1 rounded-lg border-s-4 border-muted-foreground/40 bg-foreground/5 px-2 py-1 text-xs italic">Original message unavailable</div>
  }
  return (
    <button
      type="button"
      onClick={onJump}
      className="mb-1 block w-full min-w-0 rounded-lg border-s-4 border-primary bg-foreground/[0.06] px-2 py-1 text-start text-xs outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="block font-semibold text-primary-strong">{author}</span>
      <span className="line-clamp-2 opacity-80">{replied.deletedAt ? "This message was deleted" : replied.body}</span>
    </button>
  )
}

function Reactions({ message, meId, nameOf, onReact }: Pick<MessageRowProps, "message" | "meId" | "nameOf" | "onReact">) {
  if (message.reactions.length === 0) return null
  return (
    <ul aria-label="Reactions" className="relative z-[1] -mt-1.5 flex flex-wrap gap-1 px-1 group-data-[own=true]/msg:justify-end">
      {message.reactions.map((r) => {
        const mine = r.userIds.includes(meId)
        const names = r.userIds.map((id) => (id === meId ? "You" : nameOf(id))).join(", ")
        return (
          <li key={r.emoji}>
            <button
              type="button"
              title={names}
              aria-label={`${r.emoji} ${r.userIds.length}, ${names}${mine ? ". Remove your reaction" : ". Add reaction"}`}
              aria-pressed={mine}
              onClick={() => onReact(message.id, r.emoji)}
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-full border bg-card px-1.5 text-xs shadow-sm tabular-nums outline-none hover:border-primary/50 focus-visible:ring-2 focus-visible:ring-ring",
                mine && "border-primary/50 bg-primary-soft",
              )}
            >
              <span className="text-sm leading-none">{r.emoji}</span>
              {r.userIds.length > 1 && <span>{r.userIds.length}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

function HoverToolbar({ props, actions, mine }: { props: MessageRowProps; actions: Action[]; mine: string[] }) {
  if (actions.length === 0) return null
  const reply = actions.find((a) => a.id === "reply")
  const rest = actions.filter((a) => a.id !== "reply")
  const button = "flex size-8 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
  return (
    <div className="flex shrink-0 items-center gap-0.5 self-center rounded-full bg-card/90 p-0.5 opacity-0 shadow-sm ring-1 ring-border backdrop-blur transition-opacity group-hover/msg:opacity-100 focus-within:opacity-100 has-data-popup-open:opacity-100 pointer-coarse:hidden">
      <Popover>
        <PopoverTrigger aria-label="Add reaction" className={button}>
          <SmilePlusIcon className="size-4" />
        </PopoverTrigger>
        <PopoverContent side="top" sideOffset={6} className="w-auto rounded-full p-1">
          <QuickReactions mine={mine} onPick={(emoji) => props.onReact(props.message.id, emoji)} />
        </PopoverContent>
      </Popover>
      {reply && (
        <button type="button" aria-label="Reply" onClick={reply.run} className={button}>
          <ReplyIcon className="size-4" />
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger aria-label="More actions" className={button}>
          <MoreHorizontalIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align={props.own ? "end" : "start"} className="w-44">
          {rest.map((action, i) => (
            <MenuEntry key={action.id} action={action} separatorBefore={action.destructive && i > 0} kind="dropdown" />
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function MenuEntry({ action, separatorBefore, kind }: { action: Action; separatorBefore?: boolean; kind: "dropdown" | "context" }) {
  const Item = kind === "dropdown" ? DropdownMenuItem : ContextMenuItem
  const Separator = kind === "dropdown" ? DropdownMenuSeparator : ContextMenuSeparator
  const Icon = action.icon
  return (
    <>
      {separatorBefore && <Separator />}
      <Item variant={action.destructive ? "destructive" : "default"} onClick={action.run}>
        <Icon /> {action.label}
      </Item>
    </>
  )
}

export const MessageRow = memo(function MessageRow(props: MessageRowProps) {
  const { message, own, isGroup, first, author, replied, repliedAuthor, meId, onJumpTo, onRetry, onReact } = props
  const actions = buildActions(props)
  const mine = message.reactions.filter((r) => r.userIds.includes(meId)).map((r) => r.emoji)
  const showAuthor = isGroup && !own && first
  const showAvatarSlot = isGroup && !own

  if (message.system) {
    return (
      <div id={`msg-${message.id}`} className="my-2 flex justify-center px-4">
        <span className="rounded-full bg-card/90 px-3 py-1 text-center text-xs text-muted-foreground shadow-sm">{message.body}</span>
      </div>
    )
  }

  const bubble = (
    <div
      className={cn(
        "relative w-fit max-w-full min-w-[5.5rem] rounded-2xl px-3 pt-1.5 pb-1 text-[length:var(--chat-text)] leading-snug shadow-[0_1px_0.5px_oklch(0_0_0/0.1)]",
        own ? "bg-bubble-out text-bubble-out-foreground" : "bg-bubble-in text-bubble-in-foreground",
        first && (own ? "rounded-se-md" : "rounded-ss-md"),
        message.status === "failed" && "ring-1 ring-destructive/60",
      )}
    >
      {showAuthor && (
        <p className={cn("mb-0.5 text-[0.8125rem] font-semibold", nameColorClass(author?.avatarColor ?? "slate"))}>
          {author?.displayName ?? "Unknown"}
        </p>
      )}
      {message.replyToId && !message.deletedAt && (
        <ReplyQuote replied={replied} author={repliedAuthor} onJump={() => message.replyToId && onJumpTo(message.replyToId)} />
      )}
      <div className="flex flex-wrap items-end justify-end gap-x-2">
        {message.deletedAt ? (
          <p className="me-auto flex items-center gap-1.5 italic opacity-70">
            <BanIcon className="size-3.5" /> {own ? "You deleted this message" : "This message was deleted"}
          </p>
        ) : (
          <p className="me-auto min-w-0 break-words whitespace-pre-wrap [overflow-wrap:anywhere]">{message.body}</p>
        )}
        <span className="ms-auto flex translate-y-0.5 items-center gap-1 text-[0.6875rem] tabular-nums opacity-70 select-none">
          {message.editedAt && !message.deletedAt && <span>edited</span>}
          {message.expiresAt && <TimerIcon aria-label="Disappearing message" className="size-3" />}
          <time dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
          {own && !message.deletedAt && <DeliveryStatus status={message.status} className="opacity-100" />}
        </span>
      </div>
    </div>
  )

  return (
    <div
      id={`msg-${message.id}`}
      data-own={own}
      className={cn("group/msg flex w-full gap-2 rounded-lg px-2 sm:px-4", first ? "mt-2" : "mt-0.5", own && "flex-row-reverse")}
    >
      {showAvatarSlot && (
        <div className="w-8 shrink-0">
          {first && <UserAvatar name={author?.displayName ?? "?"} color={author?.avatarColor} size="sm" />}
        </div>
      )}
      <div className={cn("flex min-w-0 max-w-[min(80%,36rem)] flex-col", own ? "items-end" : "items-start")}>
        <ContextMenu>
          <ContextMenuTrigger className="max-w-full outline-none">{bubble}</ContextMenuTrigger>
          {actions.length > 0 && (
            <ContextMenuContent className="w-52">
              <div className="px-1 py-1">
                <QuickReactions mine={mine} onPick={(emoji) => onReact(message.id, emoji)} />
              </div>
              <ContextMenuSeparator />
              {actions.map((action, i) => (
                <MenuEntry key={action.id} action={action} separatorBefore={action.destructive && i > 0} kind="context" />
              ))}
            </ContextMenuContent>
          )}
        </ContextMenu>
        <Reactions message={message} meId={meId} nameOf={props.nameOf} onReact={onReact} />
        {message.status === "failed" && message.clientId && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-destructive">
            Not sent.
            <button type="button" className="font-semibold underline underline-offset-2" onClick={() => message.clientId && onRetry(message.clientId)}>
              Retry
            </button>
          </p>
        )}
      </div>
      <HoverToolbar props={props} actions={actions} mine={mine} />
    </div>
  )
})
