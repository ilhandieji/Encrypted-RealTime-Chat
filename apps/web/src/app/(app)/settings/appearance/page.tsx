import type { Metadata } from "next"
import { RequireReady } from "@/components/relay/require-ready"
import { AppearanceSettings } from "../_components/appearance-settings"

export const metadata: Metadata = { title: "Appearance settings" }

export default function Page() {
  return (
    <RequireReady>
      <AppearanceSettings />
    </RequireReady>
  )
}
