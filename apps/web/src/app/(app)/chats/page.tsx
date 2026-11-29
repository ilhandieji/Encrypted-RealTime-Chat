import { LockIcon } from "lucide-react"
import { RelayLogo } from "@/components/relay/app-shell/relay-logo"

// Shown on desktop next to the list when no conversation is selected.
export default function ChatsIndexPage() {
  return (
    <div className="chat-wallpaper flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <RelayLogo className="size-16 rounded-2xl" />
      <div className="max-w-sm space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight">Relay</h2>
        <p className="text-sm text-muted-foreground">
          Pick a conversation from the list, or start a new one. Messages arrive in real time.
        </p>
      </div>
      <p className="mt-6 flex max-w-sm items-center gap-1.5 text-xs text-muted-foreground">
        <LockIcon className="size-3.5 shrink-0" /> End-to-end encrypted. Your history is stored only on this device.
      </p>
    </div>
  )
}
