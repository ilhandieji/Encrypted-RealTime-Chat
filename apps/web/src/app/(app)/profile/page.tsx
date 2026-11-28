import type { Metadata } from "next"
import { RequireReady } from "@/components/relay/require-ready"
import { ProfileForm } from "./_components/profile-form"

export const metadata: Metadata = { title: "Profile" }

export default function ProfilePage() {
  return (
    <RequireReady>
      <ProfileForm />
    </RequireReady>
  )
}
