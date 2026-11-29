"use client"

import { useMemo } from "react"
import { BellOffIcon, CrownIcon, TimerIcon } from "lucide-react"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Switch } from "@/components/ui/switch"
import { UserAvatar } from "@/components/relay/user-avatar"
import { UserProfilePanel, presenceLine } from "@/components/relay/user-profile-panel"
import { useChatIdentity } from "@/hooks/use-relay"
import { useRelayStore } from "@/stores/relay-store"
import { formatJoined } from "@/lib/format"
import { runAction } from "@/lib/run-action"
import { type Chat, DISAPPEARING_OPTIONS, type User } from "@/lib/relay/types"

interface ChatInfoSheetProps {
  chat: Chat
  open: boolean
  onOpenChange(open: boolean): void
}

export function ChatInfoSheet({ chat, open, onOpenChange }: ChatInfoSheetProps) {
  const identity = useChatIdentity(chat)
  const setChatFlags = useRelayStore((s) => s.setChatFlags)
  const setDisappearing = useRelayStore((s) => s.setDisappearing)
  const meId = useRelayStore((s) => s.me?.id)
  // In groups only the owner sets the timer.
  const canSetTimer = chat.kind === "direct" || chat.ownerId === meId
  if (!identity) return null

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 overflow-y-auto text-sm sm:max-w-md">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle className="text-base font-semibold">{identity.isGroup ? "Group info" : "Contact info"}</SheetTitle>
          <SheetDescription className="sr-only">Details and settings for {identity.title}</SheetDescription>
        </SheetHeader>
        <div className="space-y-6 p-5">
          {identity.isGroup ? (
            <GroupDetails chat={chat} title={identity.title} />
          ) : identity.peer ? (
            <UserProfilePanel user={identity.peer} showMessageButton={false} onNavigate={() => onOpenChange(false)} />
          ) : null}

          <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-muted/60 p-4">
            <BellOffIcon className="size-5 text-muted-foreground" />
            <span className="flex-1">
              <span className="block font-medium">Mute notifications</span>
              <span className="block text-xs text-muted-foreground">No pop-ups, and its unread count turns grey</span>
            </span>
            <Switch checked={chat.muted} onCheckedChange={(muted) => void runAction(setChatFlags(chat.id, { muted }))} />
          </label>
          <div className="mt-2 flex items-center gap-3 rounded-2xl bg-muted/60 p-4">
            <TimerIcon className="size-5 text-muted-foreground" />
            <label htmlFor="disappearing" className="flex-1">
              <span className="block font-medium">Disappearing messages</span>
              <span className="block text-xs text-muted-foreground">
                {canSetTimer ? "New messages are deleted from every device after this time" : "Only the group owner can change this"}
              </span>
            </label>
            <NativeSelect
              id="disappearing"
              value={String(chat.disappearingSeconds ?? "")}
              disabled={!canSetTimer}
              onChange={(event) => void runAction(setDisappearing(chat.id, event.target.value ? Number(event.target.value) : null))}
            >
              <NativeSelectOption value="">Off</NativeSelectOption>
              {DISAPPEARING_OPTIONS.map((seconds) => (
                <NativeSelectOption key={seconds} value={seconds}>
                  {seconds === 3600 ? "1 hour" : seconds === 86_400 ? "1 day" : "1 week"}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}

function GroupDetails({ chat, title }: { chat: Chat; title: string }) {
  const users = useRelayStore((s) => s.users)
  const meId = useRelayStore((s) => s.me?.id)
  const members = useMemo(
    () =>
      chat.memberIds
        .map((id) => users[id])
        .filter((u): u is User => !!u)
        .sort((a, b) => (a.id === meId ? -1 : b.id === meId ? 1 : a.displayName.localeCompare(b.displayName))),
    [chat.memberIds, users, meId],
  )

  return (
    <>
      <div className="flex flex-col items-center gap-3 text-center">
        <UserAvatar name={title} color={chat.avatarColor} size="2xl" group />
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
          <p className="text-sm text-muted-foreground">
            Group · {members.length} members · created {formatJoined(chat.createdAt)}
          </p>
        </div>
      </div>
      <section aria-labelledby="members-heading">
        <h3 id="members-heading" className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Members
        </h3>
        <ul className="space-y-1">
          {members.map((user) => (
            <li key={user.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
              <UserAvatar name={user.displayName} color={user.avatarColor} presence={user.presence} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{user.id === meId ? "You" : user.displayName}</span>
                <span className="block truncate text-xs text-muted-foreground">{user.about || presenceLine(user)}</span>
              </span>
              {chat.ownerId === user.id && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary-strong">
                  <CrownIcon className="size-3" /> Owner
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}
