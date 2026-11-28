"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  BellIcon,
  BellOffIcon,
  LogOutIcon,
  MailIcon,
  MailOpenIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ConfirmDialog } from "@/components/relay/confirm-dialog"
import { useRelayStore } from "@/stores/relay-store"
import { runAction } from "@/lib/run-action"
import type { Chat } from "@/lib/relay/types"

interface ChatActionsMenuProps {
  chat: Chat
  title: string
  trigger: React.ReactElement
  align?: "start" | "end"
}

/** Pin / mute / read / archive / delete — shared by the chat list row and the conversation header. */
export function ChatActionsMenu({ chat, title, trigger, align = "end" }: ChatActionsMenuProps) {
  const router = useRouter()
  const setChatFlags = useRelayStore((s) => s.setChatFlags)
  const markRead = useRelayStore((s) => s.markRead)
  const markUnread = useRelayStore((s) => s.markUnread)
  const removeChat = useRelayStore((s) => s.removeChat)
  const activeChatId = useRelayStore((s) => s.activeChatId)
  const [confirming, setConfirming] = useState(false)
  const isGroup = chat.kind === "group"

  async function remove() {
    const done = await runAction(removeChat(chat.id), isGroup ? `You left ${title}` : "Chat deleted")
    if (done !== undefined && activeChatId === chat.id) router.push("/chats")
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={trigger} />
        <DropdownMenuContent align={align} className="w-52">
          <DropdownMenuItem onClick={() => void runAction(setChatFlags(chat.id, { pinned: !chat.pinned }))}>
            {chat.pinned ? <PinOffIcon /> : <PinIcon />} {chat.pinned ? "Unpin chat" : "Pin chat"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => void runAction(setChatFlags(chat.id, { muted: !chat.muted }))}>
            {chat.muted ? <BellIcon /> : <BellOffIcon />} {chat.muted ? "Unmute notifications" : "Mute notifications"}
          </DropdownMenuItem>
          {chat.unreadCount > 0 ? (
            <DropdownMenuItem onClick={() => markRead(chat.id)}>
              <MailOpenIcon /> Mark as read
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => void runAction(markUnread(chat.id))}>
              <MailIcon /> Mark as unread
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onClick={() =>
              void runAction(setChatFlags(chat.id, { archived: !chat.archived }), chat.archived ? "Chat unarchived" : "Chat archived")
            }
          >
            {chat.archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />} {chat.archived ? "Unarchive" : "Archive"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setConfirming(true)}>
            {isGroup ? <LogOutIcon /> : <Trash2Icon />} {isGroup ? "Leave group" : "Delete chat"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={isGroup ? `Leave “${title}”?` : `Delete chat with ${title}?`}
        description={
          isGroup
            ? "You won't receive new messages from this group. Others can add you again later."
            : "The conversation will be removed from this device. This can't be undone."
        }
        confirmLabel={isGroup ? "Leave group" : "Delete chat"}
        destructive
        onConfirm={remove}
      />
    </>
  )
}
