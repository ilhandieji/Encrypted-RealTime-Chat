import { LayoutDashboardIcon, MessageCircleIcon, SettingsIcon, UsersIcon, type LucideIcon } from "lucide-react"

export interface NavItem {
  href: string
  label: string
  icon: LucideIcon
  badge?: "unread" | "requests"
}

export const PRIMARY_NAV: NavItem[] = [
  { href: "/chats", label: "Chats", icon: MessageCircleIcon, badge: "unread" },
  { href: "/contacts", label: "Contacts", icon: UsersIcon, badge: "requests" },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboardIcon },
]

export const SETTINGS_NAV: NavItem = { href: "/settings", label: "Settings", icon: SettingsIcon }

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}
