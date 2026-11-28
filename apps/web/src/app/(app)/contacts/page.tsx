import type { Metadata } from "next"
import { Suspense } from "react"
import { PageSkeleton, RequireReady } from "@/components/relay/require-ready"
import { ContactsView } from "./_components/contacts-view"

export const metadata: Metadata = { title: "Contacts" }

// ContactsView reads ?tab= (useSearchParams = runtime data) → inside <Suspense>.
export default function ContactsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <RequireReady>
        <ContactsView />
      </RequireReady>
    </Suspense>
  )
}
