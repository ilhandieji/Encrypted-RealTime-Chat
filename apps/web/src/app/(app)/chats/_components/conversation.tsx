"use client"

import { useLayoutEffect, useMemo, useState } from "react"
import Link from "next/link"
import { MessageCircleOffIcon, ShieldOffIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ConfirmDialog } from "@/components/relay/confirm-dialog"
import { RequireReady } from "@/components/relay/require-ready"
import { Skeleton } from "@/components/ui/skeleton"
import { useChatIdentity } from "@/hooks/use-relay"
import { useRelayStore } from "@/stores/relay-store"
import { firstName } from "@/lib/relay/selectors"
import { runAction } from "@/lib/run-action"
import type { Message } from "@/lib/relay/types"
import { ChatInfoSheet } from "./chat-info-sheet"
import { Composer, type ComposerMode } from "./composer"
import { ConversationHeader } from "./conversation-header"
import { MessageList } from "./message-list"
import type { MessageHandlers } from "./message-row"

export function Conversation({ chatId }: { chatId: string }) {
  return (
    <RequireReady fallback={<ConversationSkeleton />}>
      <ConversationRoute chatId={chatId} />
    </RequireReady>
  )
}

function ConversationRoute({ chatId }: { chatId: string }) {
  const chat = useRelayStore((s) => s.chats[chatId])
  if (!chat) return <ChatNotFound chatId={chatId} />
  // key: a fresh component per chat resets reply/edit state and the unread divider.
  return <ConversationView key={chatId} chatId={chatId} />
}

function ConversationView({ chatId }: { chatId: string }) {
  const chat = useRelayStore((s) => s.chats[chatId])!
  const identity = useChatIdentity(chat)
  const users = useRelayStore((s) => s.users)
  const meId = useRelayStore((s) => s.me?.id ?? "")
  const blocked = useRelayStore((s) => (identity?.peer ? s.contacts[identity.peer.id]?.status === "blocked" : false))
  const [mode, setMode] = useState<ComposerMode>(null)
  const [infoOpen, setInfoOpen] = useState(false)
  const [pendingDelete, setPendingDelete] = useState<Message | null>(null)

  // Captured once on open, before markRead clears the count.
  const [firstUnreadId] = useState(() => {
    const { messages } = useRelayStore.getState()
    const incoming = (messages[chatId] ?? []).filter((m) => m.authorId !== meId && !m.system)
    return chat.unreadCount > 0 ? (incoming[incoming.length - chat.unreadCount]?.id ?? null) : null
  })

  // Layout effect: mark the chat active before paint, so mobile never flashes the list.
  useLayoutEffect(() => {
    const { setActiveChat, markRead } = useRelayStore.getState()
    setActiveChat(chatId)
    const onVisible = () => document.visibilityState === "visible" && markRead(chatId)
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      document.removeEventListener("visibilitychange", onVisible)
      setActiveChat(null)
    }
  }, [chatId])

  const handlers = useMemo<MessageHandlers>(() => {
    const store = useRelayStore.getState
    return {
      onReply: (message) => setMode({ kind: "reply", message }),
      onEdit: (message) => setMode({ kind: "edit", message }),
      onDelete: (message) => setPendingDelete(message),
      onReact: (messageId, emoji) => void runAction(store().toggleReaction(messageId, emoji)),
      onRetry: (clientId) => void runAction(store().retryMessage(chatId, clientId)),
      onJumpTo: (messageId) => {
        const el = document.getElementById(`msg-${messageId}`)
        if (!el) return
        el.scrollIntoView({ block: "center", behavior: "smooth" })
        el.classList.remove("animate-message-flash")
        void el.offsetWidth // restart the animation
        el.classList.add("animate-message-flash")
      },
    }
  }, [chatId])

  if (!identity) return null
  const modeAuthor = mode ? (mode.message.authorId === meId ? "yourself" : firstName(users[mode.message.authorId])) : undefined
  const emptyHint = identity.isGroup
    ? `This is the beginning of ${identity.title}. Say hello to the group.`
    : `This is the beginning of your conversation with ${identity.title}.`

  return (
    <section aria-label={`Conversation with ${identity.title}`} className="flex min-w-0 flex-1 flex-col">
      <ConversationHeader chat={chat} onOpenInfo={() => setInfoOpen(true)} />
      <MessageList chat={chat} handlers={handlers} firstUnreadId={firstUnreadId} emptyHint={emptyHint} />
      {blocked && identity.peer ? (
        <div className="flex shrink-0 flex-col items-center gap-2 border-t bg-background px-4 py-4 text-center text-sm sm:flex-row sm:justify-center">
          <span className="text-muted-foreground">You blocked {identity.peer.displayName}.</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => identity.peer && void runAction(useRelayStore.getState().unblockUser(identity.peer.id), "Unblocked")}
          >
            <ShieldOffIcon /> Unblock to send messages
          </Button>
        </div>
      ) : (
        <Composer
          key={mode?.kind === "edit" ? `edit-${mode.message.id}` : "compose"}
          chatId={chatId}
          placeholder={identity.isGroup ? `Message ${identity.title}` : `Message ${firstName(identity.peer)}`}
          mode={mode}
          modeAuthor={modeAuthor}
          onClearMode={() => setMode(null)}
        />
      )}
      <ChatInfoSheet chat={chat} open={infoOpen} onOpenChange={setInfoOpen} />
      <ConfirmDialog
        open={!!pendingDelete}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title="Delete message?"
        description="It will be replaced with “This message was deleted” for everyone in the chat."
        confirmLabel="Delete for everyone"
        destructive
        onConfirm={async () => {
          if (pendingDelete) await runAction(useRelayStore.getState().deleteMessage(pendingDelete.id))
        }}
      />
    </section>
  )
}

function ChatNotFound({ chatId }: { chatId: string }) {
  // Still counts as "a conversation is open" so mobile shows this screen instead of the list.
  useLayoutEffect(() => {
    const { setActiveChat } = useRelayStore.getState()
    setActiveChat(chatId)
    return () => setActiveChat(null)
  }, [chatId])
  return (
    <div className="chat-wallpaper flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <MessageCircleOffIcon className="size-10 text-muted-foreground" />
      <div className="space-y-1">
        <h2 className="text-lg font-semibold">Chat not found</h2>
        <p className="text-sm text-muted-foreground">It may have been deleted, or you left the group.</p>
      </div>
      <Button variant="outline" render={<Link href="/chats" />} nativeButton={false}>
        Back to chats
      </Button>
    </div>
  )
}

export function ConversationSkeleton() {
  return (
    <div data-conversation-loading aria-busy="true" aria-label="Loading conversation" className="flex flex-1 flex-col">
      <div className="flex h-16 items-center gap-3 border-b px-4">
        <Skeleton className="size-10 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-3.5 w-32 rounded" />
          <Skeleton className="h-3 w-20 rounded" />
        </div>
      </div>
      <div className="chat-wallpaper flex flex-1 flex-col justify-end gap-3 p-6">
        <Skeleton className="h-10 w-2/5 rounded-2xl" />
        <Skeleton className="ms-auto h-10 w-1/3 rounded-2xl" />
        <Skeleton className="h-14 w-1/2 rounded-2xl" />
      </div>
      <div className="border-t p-3">
        <Skeleton className="h-11 rounded-full" />
      </div>
    </div>
  )
}
