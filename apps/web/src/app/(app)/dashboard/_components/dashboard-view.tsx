"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowRightIcon,
  CheckIcon,
  MessageCircleIcon,
  MessageSquarePlusIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { AddContactDialog } from "@/components/relay/add-contact-dialog"
import { CountBadge } from "@/components/relay/count-badge"
import { NewChatDialog } from "@/components/relay/new-chat-dialog"
import { PageContainer, PageHeader } from "@/components/relay/page"
import { UserAvatar } from "@/components/relay/user-avatar"
import { useContactsByStatus, useSortedChats } from "@/hooks/use-relay"
import { useRelayStore } from "@/stores/relay-store"
import { formatListTime } from "@/lib/format"
import { chatTitle, firstName, messagePreviewText, peerId } from "@/lib/relay/selectors"
import { runAction } from "@/lib/run-action"
import type { Message, User } from "@/lib/relay/types"
import { WeeklyActivity } from "./weekly-activity"

function greeting(hour: number) {
  if (hour < 5) return "Good night"
  if (hour < 12) return "Good morning"
  if (hour < 18) return "Good afternoon"
  return "Good evening"
}

export function DashboardView() {
  const me = useRelayStore((s) => s.me)!
  const users = useRelayStore((s) => s.users)
  const chats = useSortedChats()
  const friends = useContactsByStatus("friend")
  const incoming = useContactsByStatus("incoming")
  const [newChat, setNewChat] = useState(false)
  const [addContact, setAddContact] = useState(false)

  const unreadChats = chats.filter((c) => c.unreadCount > 0 && !c.archived)
  // Same rule as the Chats badge: muted chats don't count.
  const unreadTotal = unreadChats.reduce((sum, c) => (c.muted ? sum : sum + c.unreadCount), 0)
  const unreadChatCount = unreadChats.filter((c) => !c.muted).length
  const online = friends.map((c) => users[c.userId]).filter((u): u is User => !!u && u.presence !== "offline")

  return (
    <PageContainer>
      <PageHeader
        title={`${greeting(new Date().getHours())}, ${firstName(me)}`}
        description="Here's what's happening in your conversations."
        actions={
          <>
            <Button variant="outline" size="lg" onClick={() => setAddContact(true)}>
              <UserPlusIcon /> <span className="hidden sm:inline">Add contact</span>
            </Button>
            <Button size="lg" onClick={() => setNewChat(true)}>
              <MessageSquarePlusIcon /> New chat
            </Button>
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile href="/chats" icon={MessageCircleIcon} label="Unread messages" value={unreadTotal} hint={unreadChatCount ? `in ${unreadChatCount} ${unreadChatCount === 1 ? "chat" : "chats"}` : "All caught up"} />
        <StatTile href="/contacts" icon={UsersIcon} label="Contacts online" value={online.length} hint={`of ${friends.length} contacts`} />
        <StatTile href="/contacts?tab=pending" icon={UserPlusIcon} label="Contact requests" value={incoming.length} hint={incoming.length ? "Waiting for you" : "Nothing pending"} />
        <StatTile href="/chats" icon={MessageSquarePlusIcon} label="Active chats" value={chats.filter((c) => !c.archived).length} hint={`${chats.filter((c) => c.kind === "group" && !c.archived).length} groups`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <WeeklyActivity />
          <RecentActivity />
        </div>
        <div className="space-y-4 lg:col-span-2">
          {incoming.length > 0 && <RequestsCard userIds={incoming.map((c) => c.userId)} />}
          <Card title="Unread" action={{ href: "/chats", label: "All chats" }}>
            {unreadChats.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">You&apos;re all caught up.</p>
            ) : (
              <ul className="px-2 pb-2">
                {unreadChats.slice(0, 5).map((chat) => {
                  const title = chatTitle(chat, users, me.id)
                  const peer = users[peerId(chat, me.id) ?? ""]
                  return (
                    <li key={chat.id}>
                      <Link href={`/chats/${chat.id}`} className="flex items-center gap-3 rounded-xl px-3 py-2 outline-none hover:bg-accent focus-visible:bg-accent">
                        <UserAvatar name={title} color={chat.kind === "group" ? chat.avatarColor : peer?.avatarColor} group={chat.kind === "group"} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">{title}</span>
                          <span className="block text-xs text-muted-foreground">{formatListTime(chat.lastMessageAt)}</span>
                        </span>
                        <CountBadge count={chat.unreadCount} muted={chat.muted} />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
          <Card title="Online now" action={{ href: "/contacts", label: "Contacts" }}>
            {online.length === 0 ? (
              <p className="px-5 pb-5 text-sm text-muted-foreground">Nobody is online right now.</p>
            ) : (
              <ul className="flex flex-wrap gap-3 px-5 pb-5">
                {online.map((user) => (
                  <li key={user.id} className="flex w-14 flex-col items-center gap-1 text-center">
                    <UserAvatar name={user.displayName} color={user.avatarColor} presence={user.presence} size="lg" />
                    <span className="w-full truncate text-xs">{firstName(user)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <NewChatDialog open={newChat} onOpenChange={setNewChat} />
      <AddContactDialog open={addContact} onOpenChange={setAddContact} />
    </PageContainer>
  )
}

function StatTile({ href, icon: Icon, label, value, hint }: { href: string; icon: LucideIcon; label: string; value: number; hint: string }) {
  return (
    <Link href={href} className="group rounded-2xl border bg-card p-4 outline-none transition-colors hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring">
      <span className="flex items-center justify-between text-sm text-muted-foreground">
        {label}
        <Icon className="size-4 transition-colors group-hover:text-primary-strong" />
      </span>
      <span className="mt-2 block text-3xl font-semibold tracking-tight tabular-nums">{value}</span>
      <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>
    </Link>
  )
}

function Card({ title, action, children }: { title: string; action?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border bg-card" aria-label={title}>
      <header className="flex items-center justify-between px-5 pt-4 pb-3">
        <h2 className="font-semibold">{title}</h2>
        {action && (
          <Link href={action.href} className="inline-flex items-center gap-1 rounded-md text-sm font-medium text-primary-strong outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            {action.label} <ArrowRightIcon className="size-3.5" />
          </Link>
        )}
      </header>
      {children}
    </section>
  )
}

function RecentActivity() {
  const messages = useRelayStore((s) => s.messages)
  const chats = useRelayStore((s) => s.chats)
  const users = useRelayStore((s) => s.users)
  const meId = useRelayStore((s) => s.me?.id ?? "")
  const recent = useMemo(
    () =>
      Object.values(messages)
        .flat()
        .filter((m: Message) => !m.system && m.authorId !== meId && chats[m.chatId] && !chats[m.chatId]!.archived)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 6),
    [messages, chats, meId],
  )

  return (
    <Card title="Recent messages" action={{ href: "/chats", label: "Open chats" }}>
      <ul className="px-2 pb-2">
        {recent.map((m) => {
          const author = users[m.authorId]
          const chat = chats[m.chatId]!
          return (
            <li key={m.id}>
              <Link href={`/chats/${m.chatId}`} className="flex items-start gap-3 rounded-xl px-3 py-2.5 outline-none hover:bg-accent focus-visible:bg-accent">
                <UserAvatar name={author?.displayName ?? "?"} color={author?.avatarColor} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-2 text-sm">
                    <span className="truncate font-medium">{author?.displayName}</span>
                    {chat.kind === "group" && <span className="truncate text-xs text-muted-foreground">in {chat.title}</span>}
                    <span className="ms-auto shrink-0 text-xs text-muted-foreground tabular-nums">{formatListTime(m.createdAt)}</span>
                  </span>
                  <span className="line-clamp-1 text-sm text-muted-foreground">{messagePreviewText(m)}</span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function RequestsCard({ userIds }: { userIds: string[] }) {
  const users = useRelayStore((s) => s.users)
  const store = useRelayStore.getState
  return (
    <Card title="Contact requests" action={{ href: "/contacts?tab=pending", label: "View all" }}>
      <ul className="space-y-1 px-2 pb-2">
        {userIds.map((id) => {
          const user = users[id]
          if (!user) return null
          return (
            <li key={id} className="flex items-center gap-3 rounded-xl px-3 py-2">
              <UserAvatar name={user.displayName} color={user.avatarColor} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{user.displayName}</span>
                <span className="block truncate text-xs text-muted-foreground">@{user.username}</span>
              </span>
              <Button size="icon" aria-label={`Accept ${user.displayName}`} className="rounded-full" onClick={() => void runAction(store().respondToRequest(id, true), "Request accepted")}>
                <CheckIcon />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Decline ${user.displayName}`} className="rounded-full" onClick={() => void runAction(store().respondToRequest(id, false))}>
                <XIcon />
              </Button>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
