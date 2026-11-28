import { Suspense } from "react"
import type { Metadata } from "next"
import { AuthForm } from "../_components/auth-form"

export const metadata: Metadata = { title: "Sign in" }

// AuthForm reads the URL (?callbackUrl), so it sits inside <Suspense> (Next.js 16 rule).
export default function LoginPage() {
  return (
    <Suspense>
      <AuthForm mode="login" />
    </Suspense>
  )
}
