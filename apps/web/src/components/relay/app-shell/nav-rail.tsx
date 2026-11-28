"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { usePendingRequestCount, useTotalUnread } from "@/hooks/use-relay"
import { CountBadge } from "../count-badge"
import { AccountMenu } from "./account-menu"
import { PRIMARY_NAV, SETTINGS_NAV, isActive, type NavItem } from "./nav-items"
import { RelayLogo } from "./relay-logo"
import { ThemeToggle } from "./theme-toggle"

function RailLink({ item, count, active }: { item: NavItem; count?: number; active: boolean }) {
  const Icon = item.icon
  const label = count ? `${item.label}, ${count} new` : item.label
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            href={item.href}
            aria-label={label}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex size-11 items-center justify-center rounded-xl text-muted-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
              active && "bg-primary-soft text-primary-strong hover:bg-primary-soft hover:text-primary-strong",
            )}
          />
        }
      >
        <Icon className="size-[1.375rem]" strokeWidth={active ? 2.25 : 1.75} />
        {!!count && <CountBadge count={count} className="absolute -top-1 -right-1 ring-2 ring-sidebar" />}
      </TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  )
}

export function NavRail() {
  return <NavRailView pathname={usePathname()} />
}

/** `pathname: null` is the prerendered fallback (no active item yet). */
export function NavRailView({ pathname }: { pathname: string | null }) {
  const unread = useTotalUnread()
  const requests = usePendingRequestCount()
  const active = (href: string) => pathname !== null && isActive(pathname, href)
  return (
    <nav aria-label="Main" className="hidden w-[4.5rem] shrink-0 flex-col items-center gap-2 border-e bg-sidebar py-3 md:flex">
      <Link href="/chats" className="mb-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <RelayLogo />
      </Link>
      {PRIMARY_NAV.map((item) => (
        <RailLink
          key={item.href}
          item={item}
          active={active(item.href)}
          count={item.badge === "unread" ? unread : item.badge === "requests" ? requests : undefined}
        />
      ))}
      <div className="mt-auto flex flex-col items-center gap-2">
        <ThemeToggle />
        <RailLink item={SETTINGS_NAV} active={active(SETTINGS_NAV.href)} />
        <div className="mt-1 flex size-10 items-center justify-center">
          <AccountMenu />
        </div>
      </div>
    </nav>
  )
}
