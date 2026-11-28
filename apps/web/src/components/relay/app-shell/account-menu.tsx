"use client"

import Link from "next/link"
import { CheckIcon, LogOutIcon, SettingsIcon, UserRoundIcon } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useAuthStore } from "@/stores/auth-store"
import { useRelayStore } from "@/stores/relay-store"
import type { Presence, PresencePreference } from "@/lib/relay/types"
import { PresenceDot } from "../presence-dot"
import { UserAvatar } from "../user-avatar"

export const PRESENCE_OPTIONS: Array<{ value: PresencePreference; label: string; hint: string; dot: Presence }> = [
  { value: "online", label: "Online", hint: "Everyone sees you're here", dot: "online" },
  { value: "away", label: "Away", hint: "You're around, but not right now", dot: "away" },
  { value: "dnd", label: "Do not disturb", hint: "Mutes in-app notifications", dot: "dnd" },
  { value: "invisible", label: "Invisible", hint: "Appear offline to everyone", dot: "offline" },
]

/** Avatar button with a presence picker (Discord-style status). */
export function AccountMenu({ side = "right" }: { side?: "right" | "top" }) {
  const me = useRelayStore((s) => s.me)
  const setPresence = useRelayStore((s) => s.setPresence)
  if (!me) return null

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu, status ${me.presencePreference}`}
        className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <UserAvatar name={me.displayName} color={me.avatarColor} presence={me.presence} size="md" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="end" sideOffset={10} className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-3 py-2">
            <UserAvatar name={me.displayName} color={me.avatarColor} size="md" />
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-foreground">{me.displayName}</span>
              <span className="block truncate text-xs text-muted-foreground">@{me.username}</span>
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Status</DropdownMenuLabel>
          {PRESENCE_OPTIONS.map((option) => (
            <DropdownMenuItem key={option.value} onClick={() => void setPresence(option.value)} className="gap-3 py-2">
              <PresenceDot presence={option.dot} size="sm" className="ring-popover" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm">{option.label}</span>
                <span className="block text-xs text-muted-foreground">{option.hint}</span>
              </span>
              {me.presencePreference === option.value && <CheckIcon className="size-4 text-primary-strong" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/profile" />} className="gap-3">
          <UserRoundIcon className="size-4" /> Edit profile
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/settings" />} className="gap-3">
          <SettingsIcon className="size-4" /> Settings
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => void useAuthStore.getState().logout()} className="gap-3">
          <LogOutIcon className="size-4" /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
