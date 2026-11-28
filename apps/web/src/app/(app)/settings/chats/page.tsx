import type { Metadata } from "next"
import { RequireReady } from "@/components/relay/require-ready"
import { ChatSettings } from "../_components/chat-settings"

export const metadata: Metadata = { title: "Chats settings" }

export default function Page() {
  return (
    <RequireReady>
      <ChatSettings />
    </RequireReady>
  )
}
