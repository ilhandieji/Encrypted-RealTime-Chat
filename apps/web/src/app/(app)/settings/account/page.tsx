import type { Metadata } from "next"
import { RequireReady } from "@/components/relay/require-ready"
import { AccountSettings } from "../_components/account-settings"

export const metadata: Metadata = { title: "Account settings" }

export default function Page() {
  return (
    <RequireReady>
      <AccountSettings />
    </RequireReady>
  )
}
