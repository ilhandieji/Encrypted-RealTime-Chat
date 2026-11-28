import { CheckCheckIcon, CheckIcon, CircleAlertIcon, Clock3Icon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { DeliveryStatus as Status } from "@/lib/relay/types"

const LABEL: Record<Status, string> = {
  sending: "Sending",
  sent: "Sent",
  delivered: "Delivered",
  read: "Read",
  failed: "Not sent",
}

/** WhatsApp-style ticks: clock → ✓ → ✓✓ → ✓✓ in accent. */
export function DeliveryStatus({ status, className }: { status: Status; className?: string }) {
  const Icon =
    status === "sending" ? Clock3Icon : status === "sent" ? CheckIcon : status === "failed" ? CircleAlertIcon : CheckCheckIcon
  return (
    <Icon
      role="img"
      aria-label={LABEL[status]}
      className={cn(
        "size-3.5 shrink-0",
        status === "read" && "text-primary-strong",
        status === "failed" && "text-destructive",
        (status === "sending" || status === "sent" || status === "delivered") && "opacity-70",
        className,
      )}
    />
  )
}
