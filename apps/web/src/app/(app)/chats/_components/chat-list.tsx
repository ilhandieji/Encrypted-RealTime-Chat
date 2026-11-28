"use client"

import { useMemo, useState } from "react"
import { ArchiveIcon, ArrowLeftIcon, MessageSquarePlusIcon, SearchIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { NewChatDialog } from "@/components/relay/new-chat-dialog"
import { useSortedChats } from "@/hooks/use-relay"
import { useRelayStore } from "@/stores/relay-store"
import { chatTitle, lastVisibleMessage } from "@/lib/relay/selectors"
import { cn } from "@/lib/utils"
import { ChatListItem } from "./chat-list-item"

const FILTERS = [
  { id: "all", label: "All" },
  { id: "unread", label: "Unread" },
  { id: "groups", label: "Groups" },
  { id: "direct", label: "People" },
] as const

type Filter = (typeof FILTERS)[number]["id"]

export function ChatList({ activeChatId }: { activeChatId: string | null }) {
  const chats = useSortedChats()
  const users = useRelayStore((s) => s.users)
  const messages = useRelayStore((s) => s.messages)
  const meId = useRelayStore((s) => s.me?.id ?? "")
  const [filter, setFilter] = useState<Filter>("all")
  const [query, setQuery] = useState("")
  const [showArchived, setShowArchived] = useState(false)
  const [newChatOpen, setNewChatOpen] = useState(false)

  const archivedCount = useMemo(() => chats.filter((c) => c.archived).length, [chats])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return chats.filter((chat) => {
      if (chat.archived !== showArchived) return false
      if (filter === "unread" && chat.unreadCount === 0) return false
      if (filter === "groups" && chat.kind !== "group") return false
      if (filter === "direct" && chat.kind !== "direct") return false
      if (!q) return true
      const title = chatTitle(chat, users, meId).toLowerCase()
      const last = lastVisibleMessage(messages[chat.id])?.body.toLowerCase() ?? ""
      return title.includes(q) || last.includes(q)
    })
  }, [chats, filter, query, showArchived, users, messages, meId])

  return (
    <section aria-label="Chats" className="flex h-full min-h-0 flex-col">
      <header className="flex items-center gap-2 px-4 pt-4 pb-2">
        {showArchived ? (
          <>
            <Button variant="ghost" size="icon" aria-label="Back to chats" onClick={() => setShowArchived(false)}>
              <ArrowLeftIcon className="size-5" />
            </Button>
            <h1 className="flex-1 text-xl font-semibold tracking-tight">Archived</h1>
          </>
        ) : (
          <>
            <h1 className="flex-1 text-2xl font-semibold tracking-tight">Chats</h1>
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button variant="ghost" size="icon-lg" aria-label="New chat" className="rounded-full" onClick={() => setNewChatOpen(true)} />
                }
              >
                <MessageSquarePlusIcon className="size-5" />
              </TooltipTrigger>
              <TooltipContent>New chat</TooltipContent>
            </Tooltip>
          </>
        )}
      </header>

      <div className="space-y-3 px-4 pb-3">
        <div className="relative">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search chats"
            placeholder="Search chats and messages"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            className="h-10 rounded-full border-transparent bg-muted ps-10 pe-9 focus-visible:border-ring dark:bg-muted [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery("")}
              className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <XIcon className="size-4" />
            </button>
          )}
        </div>
        {!showArchived && (
          <div role="group" aria-label="Filter chats" className="flex gap-1.5 overflow-x-auto scrollbar-slim">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "h-8 shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  filter === f.id ? "bg-primary-soft text-primary-strong" : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 scrollbar-slim">
        {!showArchived && archivedCount > 0 && !query && filter === "all" && (
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className="mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start text-sm font-medium hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
          >
            <span className="flex size-12 items-center justify-center text-muted-foreground">
              <ArchiveIcon className="size-5" />
            </span>
            <span className="flex-1">Archived</span>
            <span className="text-xs text-muted-foreground tabular-nums">{archivedCount}</span>
          </button>
        )}
        {visible.length === 0 ? (
          <EmptyList query={query} filter={filter} archived={showArchived} onNewChat={() => setNewChatOpen(true)} />
        ) : (
          <ul className="space-y-0.5">
            {visible.map((chat) => (
              <ChatListItem key={chat.id} chat={chat} isActive={chat.id === activeChatId} />
            ))}
          </ul>
        )}
      </div>

      <NewChatDialog open={newChatOpen} onOpenChange={setNewChatOpen} />
    </section>
  )
}

function EmptyList({ query, filter, archived, onNewChat }: { query: string; filter: Filter; archived: boolean; onNewChat: () => void }) {
  const message = query
    ? `No chats match “${query}”.`
    : archived
      ? "No archived chats."
      : filter === "unread"
        ? "You're all caught up."
        : filter === "groups"
          ? "You're not in any groups yet."
          : "No conversations yet."
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <p className="text-sm text-muted-foreground">{message}</p>
      {!query && !archived && filter !== "unread" && (
        <Button variant="outline" onClick={onNewChat}>
          <MessageSquarePlusIcon /> Start a chat
        </Button>
      )}
    </div>
  )
}
