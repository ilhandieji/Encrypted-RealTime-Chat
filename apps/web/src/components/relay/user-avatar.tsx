import { UsersIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { initials } from "@/lib/format"
import type { AvatarColor, Presence } from "@/lib/relay/types"
import { PresenceDot } from "./presence-dot"

const COLOR_CLASSES: Record<AvatarColor, string> = {
  orange: "bg-[oklch(0.9_0.07_55)] text-[oklch(0.42_0.13_45)] dark:bg-[oklch(0.38_0.09_50)] dark:text-[oklch(0.92_0.06_60)]",
  rose: "bg-[oklch(0.9_0.06_10)] text-[oklch(0.45_0.15_10)] dark:bg-[oklch(0.38_0.09_10)] dark:text-[oklch(0.92_0.05_10)]",
  violet: "bg-[oklch(0.9_0.06_295)] text-[oklch(0.45_0.15_295)] dark:bg-[oklch(0.38_0.09_295)] dark:text-[oklch(0.92_0.05_295)]",
  blue: "bg-[oklch(0.9_0.06_250)] text-[oklch(0.45_0.14_255)] dark:bg-[oklch(0.38_0.09_255)] dark:text-[oklch(0.92_0.05_250)]",
  teal: "bg-[oklch(0.9_0.06_190)] text-[oklch(0.42_0.09_190)] dark:bg-[oklch(0.38_0.06_190)] dark:text-[oklch(0.92_0.05_190)]",
  green: "bg-[oklch(0.9_0.07_150)] text-[oklch(0.42_0.12_150)] dark:bg-[oklch(0.38_0.08_150)] dark:text-[oklch(0.92_0.06_150)]",
  slate: "bg-[oklch(0.91_0.01_70)] text-[oklch(0.42_0.02_70)] dark:bg-[oklch(0.36_0.01_70)] dark:text-[oklch(0.9_0.01_70)]",
}

export const AVATAR_COLORS = Object.keys(COLOR_CLASSES) as AvatarColor[]

const SIZE_CLASSES = {
  xs: "size-6 text-[0.625rem]",
  sm: "size-8 text-xs",
  md: "size-10 text-sm",
  lg: "size-12 text-base",
  xl: "size-20 text-2xl",
  "2xl": "size-28 text-4xl",
} as const

export type AvatarSize = keyof typeof SIZE_CLASSES

interface UserAvatarProps {
  name: string
  color?: AvatarColor
  size?: AvatarSize
  presence?: Presence
  group?: boolean
  className?: string
}

/** Initials avatar (image upload arrives with the storage backend). */
export function UserAvatar({ name, color = "slate", size = "md", presence, group, className }: UserAvatarProps) {
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <span
        aria-hidden
        className={cn(
          "inline-flex items-center justify-center rounded-full font-semibold tracking-tight select-none",
          SIZE_CLASSES[size],
          COLOR_CLASSES[color],
        )}
      >
        {group ? <UsersIcon className="size-[45%]" /> : initials(name)}
      </span>
      {presence && <PresenceDot presence={presence} size={size} className="absolute -right-0.5 -bottom-0.5" />}
    </span>
  )
}

const NAME_CLASSES: Record<AvatarColor, string> = {
  orange: "text-[oklch(0.52_0.15_45)] dark:text-[oklch(0.8_0.12_55)]",
  rose: "text-[oklch(0.52_0.17_10)] dark:text-[oklch(0.8_0.11_10)]",
  violet: "text-[oklch(0.5_0.17_295)] dark:text-[oklch(0.8_0.11_295)]",
  blue: "text-[oklch(0.5_0.15_255)] dark:text-[oklch(0.8_0.1_250)]",
  teal: "text-[oklch(0.48_0.09_190)] dark:text-[oklch(0.8_0.08_190)]",
  green: "text-[oklch(0.48_0.13_150)] dark:text-[oklch(0.8_0.11_150)]",
  slate: "text-[oklch(0.45_0.02_70)] dark:text-[oklch(0.8_0.01_70)]",
}

/** Author name color in group chats (contrast-checked for both themes). */
export function nameColorClass(color: AvatarColor) {
  return NAME_CLASSES[color]
}
