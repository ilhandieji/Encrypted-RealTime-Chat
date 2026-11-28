import type { Metadata } from "next"
import { RequireReady } from "@/components/relay/require-ready"
import { NotificationSettings } from "../_components/notification-settings"

export const metadata: Metadata = { title: "Notifications settings" }

export default function Page() {
  return (
    <RequireReady>
      <NotificationSettings />
    </RequireReady>
  )
}
