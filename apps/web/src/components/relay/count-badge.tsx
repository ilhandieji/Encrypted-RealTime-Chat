import { cn } from "@/lib/utils"

/** Unread / pending counter. Hidden from screen readers when a parent already announces the count. */
export function CountBadge({ count, muted, className }: { count: number; muted?: boolean; className?: string }) {
  if (count <= 0) return null
  return (
    <span
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[0.6875rem] font-semibold tabular-nums",
        muted ? "bg-muted-foreground/25 text-foreground" : "bg-primary text-primary-foreground",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  )
}
