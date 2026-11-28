"use client"

import { ListSkeleton, RequireReady } from "@/components/relay/require-ready"
import { useRelayStore } from "@/stores/relay-store"
import { cn } from "@/lib/utils"
import { ChatList } from "./chat-list"

/**
 * Desktop: list + conversation side by side.
 * Mobile: one at a time. A mounted conversation sets `activeChatId` (and clears it in
 * its effect cleanup, which also runs when Next.js hides the page with <Activity>).
 * Before hydration, the conversation skeleton is detected with CSS :has().
 */
export function ChatsLayout({ children }: { children: React.ReactNode }) {
  const activeChatId = useRelayStore((s) => s.activeChatId)
  const open = activeChatId !== null
  return (
    <div className="group/chats flex h-full min-h-0">
      <aside
        className={cn(
          "h-full w-full shrink-0 border-e bg-background group-has-[[data-conversation-loading]]/chats:hidden md:block! md:w-[22rem] lg:w-[24rem]",
          open && "hidden",
        )}
      >
        <RequireReady fallback={<ChatListSkeleton />}>
          <ChatList activeChatId={activeChatId} />
        </RequireReady>
      </aside>
      <div className={cn("hidden min-w-0 flex-1 group-has-[[data-conversation-loading]]/chats:flex md:flex", open && "flex")}>{children}</div>
    </div>
  )
}

function ChatListSkeleton() {
  return (
    <div className="pt-4">
      <p className="px-4 pb-4 text-2xl font-semibold tracking-tight">Chats</p>
      <ListSkeleton />
    </div>
  )
}
