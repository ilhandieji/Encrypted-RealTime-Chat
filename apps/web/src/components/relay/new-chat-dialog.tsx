"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeftIcon, CheckIcon, Loader2Icon, SearchIcon, UsersIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useContactsByStatus } from "@/hooks/use-relay"
import { useRelayStore } from "@/stores/relay-store"
import { runAction } from "@/lib/run-action"
import { PRESENCE_LABEL } from "@/lib/relay/selectors"
import { cn } from "@/lib/utils"
import type { User } from "@/lib/relay/types"
import { UserAvatar } from "./user-avatar"

const MAX_GROUP_NAME = 40

interface NewChatDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialMode?: "direct" | "group"
}

export function NewChatDialog({ open, onOpenChange, initialMode = "direct" }: NewChatDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(40rem,calc(100dvh-2rem))] flex-col gap-0 p-0 sm:max-w-md">
        {/* Remount on open so the form always starts clean. */}
        {open && <NewChatForm initialMode={initialMode} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function NewChatForm({ initialMode, onDone }: { initialMode: "direct" | "group"; onDone: () => void }) {
  const router = useRouter()
  const friends = useContactsByStatus("friend")
  const users = useRelayStore((s) => s.users)
  const openDirectChat = useRelayStore((s) => s.openDirectChat)
  const createGroup = useRelayStore((s) => s.createGroup)

  const [mode, setMode] = useState(initialMode)
  const [query, setQuery] = useState("")
  const [selected, setSelected] = useState<string[]>([])
  const [groupName, setGroupName] = useState("")
  const [pending, setPending] = useState(false)

  const people = useMemo(() => {
    const q = query.trim().toLowerCase()
    return friends
      .map((c) => users[c.userId])
      .filter((u): u is User => !!u)
      .filter((u) => !q || u.displayName.toLowerCase().includes(q) || u.username.includes(q))
      .sort((a, b) => a.displayName.localeCompare(b.displayName))
  }, [friends, users, query])

  async function startDirect(userId: string) {
    setPending(true)
    const chatId = await runAction(openDirectChat(userId))
    setPending(false)
    if (!chatId) return
    onDone()
    router.push(`/chats/${chatId}`)
  }

  async function submitGroup(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    const chatId = await runAction(createGroup(groupName, selected), "Group created")
    setPending(false)
    if (!chatId) return
    onDone()
    router.push(`/chats/${chatId}`)
  }

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const isGroup = mode === "group"

  return (
    <form onSubmit={submitGroup} className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="gap-1 border-b p-4">
        <div className="flex items-center gap-2">
          {isGroup && (
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Back to new chat" onClick={() => setMode("direct")}>
              <ArrowLeftIcon />
            </Button>
          )}
          <DialogTitle className="text-base font-semibold">{isGroup ? "New group" : "New chat"}</DialogTitle>
        </div>
        <DialogDescription className="text-sm">
          {isGroup ? "Pick people and give the group a name." : "Start a conversation with one of your contacts."}
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3 border-b p-4">
        {isGroup && (
          <div className="space-y-1.5">
            <label htmlFor="group-name" className="text-sm font-medium">
              Group name
            </label>
            <Input
              id="group-name"
              value={groupName}
              maxLength={MAX_GROUP_NAME}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Weekend plans"
              autoComplete="off"
            />
          </div>
        )}
        <div className="relative">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Search contacts"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search contacts"
            className="ps-9"
            autoComplete="off"
          />
        </div>
        {isGroup && selected.length > 0 && (
          <ul aria-label="Selected people" className="flex flex-wrap gap-1.5">
            {selected.map((id) => (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => toggle(id)}
                  className="inline-flex h-7 items-center gap-1 rounded-full bg-primary-soft ps-1 pe-2 text-xs font-medium text-foreground"
                  aria-label={`Remove ${users[id]?.displayName}`}
                >
                  <UserAvatar name={users[id]?.displayName ?? "?"} color={users[id]?.avatarColor} size="xs" />
                  {users[id]?.displayName.split(" ")[0]}
                  <XIcon className="size-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-2 scrollbar-slim">
        {!isGroup && (
          <button
            type="button"
            onClick={() => setMode("group")}
            className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-start hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <UsersIcon className="size-5" />
            </span>
            <span className="text-sm font-medium">New group</span>
          </button>
        )}
        {people.length === 0 ? (
          <div className="px-4 py-10 text-center text-sm text-muted-foreground">
            {friends.length === 0 ? (
              <>
                You don&apos;t have contacts yet.{" "}
                <Link href="/contacts" onClick={onDone} className="font-medium text-primary-strong underline underline-offset-4">
                  Add someone
                </Link>
              </>
            ) : (
              <>No contacts match “{query}”.</>
            )}
          </div>
        ) : (
          <ul aria-label="Contacts">
            {people.map((user) => {
              const checked = selected.includes(user.id)
              return (
                <li key={user.id}>
                  <button
                    type="button"
                    disabled={pending && !isGroup}
                    aria-pressed={isGroup ? checked : undefined}
                    onClick={() => (isGroup ? toggle(user.id) : void startDirect(user.id))}
                    className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-start hover:bg-accent focus-visible:bg-accent focus-visible:outline-none disabled:opacity-60"
                  >
                    <UserAvatar name={user.displayName} color={user.avatarColor} presence={user.presence} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{user.displayName}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {user.about || PRESENCE_LABEL[user.presence]}
                      </span>
                    </span>
                    {isGroup && (
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-5 items-center justify-center rounded-full border-2 border-input",
                          checked && "border-primary bg-primary text-primary-foreground",
                        )}
                      >
                        {checked && <CheckIcon className="size-3" strokeWidth={3} />}
                      </span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {isGroup && (
        <div className="flex items-center justify-between gap-3 border-t p-4">
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {selected.length === 0 ? "No one selected" : `${selected.length} selected`}
          </p>
          <Button type="submit" disabled={pending || !groupName.trim() || selected.length === 0}>
            {pending && <Loader2Icon className="animate-spin" />}
            Create group
          </Button>
        </div>
      )}
    </form>
  )
}
