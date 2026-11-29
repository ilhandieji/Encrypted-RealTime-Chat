import type { Metadata } from "next"
import { RequireReady } from "@/components/relay/require-ready"
import { DevicesSettings } from "../_components/devices-settings"

export const metadata: Metadata = { title: "Devices" }

export default function Page() {
  return (
    <RequireReady>
      <DevicesSettings />
    </RequireReady>
  )
}
