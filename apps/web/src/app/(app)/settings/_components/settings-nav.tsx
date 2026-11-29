"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { BellIcon, LaptopIcon, LockIcon, MessageSquareTextIcon, PaletteIcon, UserRoundIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export const SETTINGS_SECTIONS = [
  { href: "/settings/account", label: "Account", icon: UserRoundIcon },
  { href: "/settings/appearance", label: "Appearance", icon: PaletteIcon },
  { href: "/settings/chats", label: "Chats", icon: MessageSquareTextIcon },
  { href: "/settings/notifications", label: "Notifications", icon: BellIcon },
  { href: "/settings/privacy", label: "Privacy", icon: LockIcon },
  { href: "/settings/devices", label: "Devices", icon: LaptopIcon },
]

export function SettingsNav() {
  return <SettingsNavView pathname={usePathname()} />
}

/** Vertical list on desktop, horizontally scrolling pills on mobile. */
export function SettingsNavView({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Settings sections">
      <ul className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-slim md:flex-col md:gap-1 md:overflow-visible">
        {SETTINGS_SECTIONS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href
          return (
            <li key={href} className="shrink-0">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center gap-2.5 rounded-full px-3.5 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring md:h-10 md:rounded-xl md:px-3",
                  active && "bg-primary-soft text-primary-strong hover:bg-primary-soft hover:text-primary-strong",
                )}
              >
                <Icon className="size-4" />
                {label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
