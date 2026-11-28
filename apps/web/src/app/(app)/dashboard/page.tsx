import type { Metadata } from "next"
import { RequireReady } from "@/components/relay/require-ready"
import { DashboardView } from "./_components/dashboard-view"

export const metadata: Metadata = { title: "Dashboard" }

export default function DashboardPage() {
  return (
    <RequireReady>
      <DashboardView />
    </RequireReady>
  )
}
