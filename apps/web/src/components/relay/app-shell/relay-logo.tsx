import { cn } from "@/lib/utils"

/** Relay mark: a speech bubble passing a message forward. */
export function RelayLogo({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground", className)}
    >
      <svg viewBox="0 0 24 24" fill="none" aria-hidden className="size-[62%]">
        <path
          d="M12 3.5c-4.97 0-9 3.36-9 7.5 0 2.2 1.14 4.18 2.95 5.55L5.2 20.5l4.3-2.17c.8.17 1.64.27 2.5.27 4.97 0 9-3.36 9-7.5s-4.03-7.6-9-7.6Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M8.5 11h6.2M12.3 8.4l2.6 2.6-2.6 2.6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="sr-only">Relay</span>
    </span>
  )
}
