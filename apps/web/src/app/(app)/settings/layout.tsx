import type { Metadata } from "next"
import { Suspense } from "react"
import { PageContainer, PageHeader } from "@/components/relay/page"
import { SettingsNav, SettingsNavView } from "./_components/settings-nav"

export const metadata: Metadata = { title: "Settings" }

export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <PageContainer className="max-w-5xl">
      <PageHeader title="Settings" description="Preferences are saved on this device." />
      <div className="grid gap-6 md:grid-cols-[13rem_1fr]">
        <div className="md:sticky md:top-0 md:self-start">
          {/* Active state reads the URL → small Suspense boundary with a static fallback. */}
          <Suspense fallback={<SettingsNavView pathname={null} />}>
            <SettingsNav />
          </Suspense>
        </div>
        {/* Layout always renders {children}; each page guards its own data (instant-navigation friendly). */}
        <div className="min-w-0 space-y-6">
          {children}
        </div>
      </div>
    </PageContainer>
  )
}
