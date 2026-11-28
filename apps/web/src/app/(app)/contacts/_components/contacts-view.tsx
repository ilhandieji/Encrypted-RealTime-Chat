"use client"

import { useMemo, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  BanIcon,
  CheckIcon,
  MessageCircleIcon,
  MoreVerticalIcon,
  SearchIcon,
  ShieldCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  UserRoundIcon,
  XIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { AddContactDialog } from "@/components/relay/add-contact-dialog"
import { PageContainer, PageHeader, SegmentedTabs } from "@/components/relay/page"
import { UserAvatar } from "@/components/relay/user-avatar"
import { UserProfilePanel, presenceLine } from "@/components/relay/user-profile-panel"
import { useRelayStore } from "@/stores/relay-store"
import { runAction } from "@/lib/run-action"
import type { Contact, User } from "@/lib/relay/types"

type Tab = "online" | "all" | "pending" | "blocked"
const TABS: Tab[] = ["online", "all", "pending", "blocked"]

interface Row {
  contact: Contact
  user: User
}

export function ContactsView() {
  const searchParams = useSearchParams()
  const initialTab = searchParams.get("tab")
  const contacts = useRelayStore((s) => s.contacts)
  const users = useRelayStore((s) => s.users)
  const [tab, setTab] = useState<Tab>(TABS.includes(initialTab as Tab) ? (initialTab as Tab) : "online")
  const [query, setQuery] = useState("")
  const [adding, setAdding] = useState(false)
  const [profileId, setProfileId] = useState<string | null>(null)

  const rows = useMemo(() => {
    const all = Object.values(contacts)
      .map((contact) => ({ contact, user: users[contact.userId] }))
      .filter((row): row is Row => !!row.user)
      .sort((a, b) => a.user.displayName.localeCompare(b.user.displayName))
    const q = query.trim().toLowerCase()
    const matches = (r: Row) => !q || r.user.displayName.toLowerCase().includes(q) || r.user.username.includes(q)
    const friends = all.filter((r) => r.contact.status === "friend")
    return {
      online: friends.filter((r) => r.user.presence !== "offline").filter(matches),
      all: friends.filter(matches),
      incoming: all.filter((r) => r.contact.status === "incoming").filter(matches),
      outgoing: all.filter((r) => r.contact.status === "outgoing").filter(matches),
      blocked: all.filter((r) => r.contact.status === "blocked").filter(matches),
      counts: {
        online: friends.filter((r) => r.user.presence !== "offline").length,
        all: friends.length,
        pending: all.filter((r) => r.contact.status === "incoming" || r.contact.status === "outgoing").length,
        incoming: all.filter((r) => r.contact.status === "incoming").length,
        blocked: all.filter((r) => r.contact.status === "blocked").length,
      },
    }
  }, [contacts, users, query])

  const profileUser = profileId ? users[profileId] : undefined

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader
        title="Contacts"
        description={`${rows.counts.all} contacts · ${rows.counts.online} online`}
        actions={
          <Button size="lg" onClick={() => setAdding(true)}>
            <UserPlusIcon /> Add contact
          </Button>
        }
      />

      <div className="mb-4 space-y-3">
        <SegmentedTabs
          label="Contact lists"
          value={tab}
          onChange={setTab}
          items={[
            { value: "online", label: "Online", count: rows.counts.online },
            { value: "all", label: "All", count: rows.counts.all },
            { value: "pending", label: "Pending", count: rows.counts.pending, highlight: rows.counts.incoming > 0 },
            { value: "blocked", label: "Blocked", count: rows.counts.blocked },
          ]}
        />
        <div className="relative">
          <SearchIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search contacts"
            placeholder="Search by name or username"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-10 rounded-full border-transparent bg-muted ps-10 dark:bg-muted"
          />
        </div>
      </div>

      {tab === "pending" ? (
        <>
          <Section title="Received" rows={rows.incoming} empty="No requests waiting for you." onOpen={setProfileId} />
          <Section title="Sent" rows={rows.outgoing} empty="You haven't sent any requests." onOpen={setProfileId} />
        </>
      ) : tab === "blocked" ? (
        <Section rows={rows.blocked} empty="You haven't blocked anyone." onOpen={setProfileId} />
      ) : (
        <Section
          rows={tab === "online" ? rows.online : rows.all}
          empty={query ? `No contacts match “${query}”.` : tab === "online" ? "None of your contacts are online right now." : "No contacts yet. Add someone by their username."}
          onOpen={setProfileId}
         
        />
      )}

      <AddContactDialog open={adding} onOpenChange={setAdding} />
      <Sheet open={!!profileUser} onOpenChange={(open) => !open && setProfileId(null)}>
        <SheetContent side="right" className="w-full overflow-y-auto text-sm sm:max-w-md">
          <SheetHeader className="border-b px-5 py-4">
            <SheetTitle className="text-base font-semibold">Profile</SheetTitle>
            <SheetDescription className="sr-only">Profile of {profileUser?.displayName}</SheetDescription>
          </SheetHeader>
          {profileUser && (
            <div className="p-5">
              <UserProfilePanel user={profileUser} onNavigate={() => setProfileId(null)} />
            </div>
          )}
        </SheetContent>
      </Sheet>
    </PageContainer>
  )
}

function Section({ title, rows, empty, onOpen }: { title?: string; rows: Row[]; empty: string; onOpen: (id: string) => void }) {
  return (
    <section className="mb-6" aria-label={title}>
      {title && (
        <h2 className="mb-2 px-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          {title} — {rows.length}
        </h2>
      )}
      {rows.length === 0 ? (
        <p className="rounded-2xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y rounded-2xl border bg-card">
          {rows.map((row) => (
            <li key={row.user.id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
              <button
                type="button"
                onClick={() => onOpen(row.user.id)}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-start outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <UserAvatar
                  name={row.user.displayName}
                  color={row.user.avatarColor}
                  presence={row.contact.status === "friend" ? row.user.presence : undefined}
                  size="lg"
                />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{row.user.displayName}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    @{row.user.username}
                    {row.contact.status === "friend" && ` · ${row.user.about || presenceLine(row.user)}`}
                  </span>
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-1">
                <RowActions row={row} onProfile={() => onOpen(row.user.id)} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function IconAction({ label, onClick, children, tone }: { label: string; onClick: () => void; children: React.ReactNode; tone?: "primary" | "danger" }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant={tone === "primary" ? "default" : "ghost"}
            size="icon-lg"
            aria-label={label}
            onClick={onClick}
            className={tone === "danger" ? "rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive" : "rounded-full"}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

/** Buttons at the end of a row; which ones depends on the relationship (`row.contact.status`). */
function RowActions({ row, onProfile }: { row: Row; onProfile: () => void }) {
  const router = useRouter()
  const { openDirectChat, removeContact, blockUser, unblockUser, respondToRequest } = useRelayStore.getState()
  const { id, displayName } = row.user
  const act = (promise: Promise<unknown>, message?: string) => void runAction(promise, message)

  switch (row.contact.status) {
    case "incoming":
      return (
        <>
          <IconAction label={`Accept ${displayName}`} tone="primary" onClick={() => act(respondToRequest(id, true), `You and ${displayName} are now contacts`)}>
            <CheckIcon className="size-5" />
          </IconAction>
          <IconAction label={`Decline ${displayName}`} tone="danger" onClick={() => act(respondToRequest(id, false))}>
            <XIcon className="size-5" />
          </IconAction>
        </>
      )
    case "outgoing":
      return (
        <IconAction label={`Cancel request to ${displayName}`} tone="danger" onClick={() => act(removeContact(id), "Request cancelled")}>
          <XIcon className="size-5" />
        </IconAction>
      )
    case "blocked":
      return (
        <Button variant="outline" onClick={() => act(unblockUser(id), `${displayName} unblocked`)}>
          <ShieldCheckIcon /> Unblock
        </Button>
      )
    default:
      return (
        <>
          <IconAction
            label={`Message ${displayName}`}
            onClick={async () => {
              const chatId = await runAction(openDirectChat(id))
              if (chatId) router.push(`/chats/${chatId}`)
            }}
          >
            <MessageCircleIcon className="size-5" />
          </IconAction>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-lg" aria-label={`More for ${displayName}`} className="rounded-full" />}>
              <MoreVerticalIcon className="size-5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={onProfile}>
                <UserRoundIcon /> View profile
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => act(removeContact(id), "Contact removed")}>
                <UserMinusIcon /> Remove contact
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => act(blockUser(id), `${displayName} blocked`)}>
                <BanIcon /> Block
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )
  }
}
