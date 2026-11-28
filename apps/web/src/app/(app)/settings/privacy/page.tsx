import type { Metadata } from "next"
import { RequireReady } from "@/components/relay/require-ready"
import { PrivacySettings } from "../_components/privacy-settings"

export const metadata: Metadata = { title: "Privacy settings" }

export default function Page() {
  return (
    <RequireReady>
      <PrivacySettings />
    </RequireReady>
  )
}
