"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { usePendingRequestCount, useTotalUnread } from "@/hooks/use-relay"
import { CountBadge } from "../count-badge"
import { PRIMARY_NAV, SETTINGS_NAV, isActive } from "./nav-items"

const ITEMS = [...PRIMARY_NAV, SETTINGS_NAV]

export function BottomNav() {
  return <BottomNavView pathname={usePathname()} />
}

/** Mobile tab bar (≤ 5 items). `pathname: null` is the prerendered fallback. */
export function BottomNavView({ pathname }: { pathname: string | null }) {
  const unread = useTotalUnread()
  const requests = usePendingRequestCount()
  return (
    <nav aria-label="Main" className="flex shrink-0 border-t bg-sidebar pb-[env(safe-area-inset-bottom)] md:hidden">
      {ITEMS.map((item) => {
        const active = pathname !== null && isActive(pathname, item.href)
        const count = item.badge === "unread" ? unread : item.badge === "requests" ? requests : 0
        const Icon = item.icon
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            aria-label={count ? `${item.label}, ${count} new` : undefined}
            className={cn(
              "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[0.6875rem] font-medium text-muted-foreground outline-none focus-visible:bg-sidebar-accent",
              active && "text-primary-strong",
            )}
          >
            <span className={cn("relative flex h-7 w-14 items-center justify-center rounded-full transition-colors", active && "bg-primary-soft")}>
              <Icon className="size-5" strokeWidth={active ? 2.25 : 1.75} />
              <CountBadge count={count} className="absolute -top-1.5 right-1 h-4 min-w-4 px-1 text-[0.625rem] ring-2 ring-sidebar" />
            </span>
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}
