import { MinusIcon, MoonIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import { PRESENCE_LABEL } from "@/lib/relay/selectors"
import type { Presence } from "@/lib/relay/types"

const SIZE: Record<string, string> = {
  xs: "size-2.5",
  sm: "size-3",
  md: "size-3.5",
  lg: "size-4",
  xl: "size-5",
  "2xl": "size-6",
}

const COLOR: Record<Presence, string> = {
  online: "bg-presence-online",
  away: "bg-presence-away text-[oklch(0.35_0.08_80)]",
  dnd: "bg-presence-dnd text-white",
  offline: "bg-presence-offline",
}

/** Presence is shown with color AND shape (moon / bar / hollow) so it never relies on color alone. */
export function PresenceDot({ presence, size = "md", className }: { presence: Presence; size?: string; className?: string }) {
  return (
    <span
      role="img"
      aria-label={PRESENCE_LABEL[presence]}
      className={cn(
        "inline-flex items-center justify-center rounded-full ring-2 ring-background",
        SIZE[size] ?? SIZE.md,
        COLOR[presence],
        presence === "offline" && "bg-background ring-0 outline-[2.5px] -outline-offset-[3px] outline-presence-offline border-2 border-background",
        className,
      )}
    >
      {presence === "dnd" && <MinusIcon className="size-[80%]" strokeWidth={4} />}
      {presence === "away" && <MoonIcon className="size-[65%] fill-current" strokeWidth={0} />}
    </span>
  )
}
