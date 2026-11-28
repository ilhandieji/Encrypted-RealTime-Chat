"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { apiFetch } from "@/lib/api"
import { env } from "@/lib/env"
import { cn } from "@/lib/utils"

type Mode = "login" | "register"
type Provider = { id: string; name: string }

const COPY = {
  login: { title: "Welcome back", submit: "Sign in", switchText: "New to Relay?", switchLink: "Create an account", href: "/register" },
  register: { title: "Create your account", submit: "Create account", switchText: "Already have an account?", switchLink: "Sign in", href: "/login" },
} as const

// ?error= values the API's OAuth callback may send back.
const ERRORS: Record<string, string> = {
  EmailInUse: "This email is already used by another account.",
  OAuthFailed: "Sign-in with that provider failed. Please try again.",
}

/** Only allow redirects to paths inside this app (blocks "//evil.com" style open redirects). */
const safePath = (value: string | null) => (value?.startsWith("/") && !value.startsWith("//") ? value : "/chats")

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter()
  const params = useSearchParams()
  const callbackUrl = safePath(params.get("callbackUrl"))
  const urlError = params.get("error")

  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(urlError ? (ERRORS[urlError] ?? "Sign-in failed. Please try again.") : null)
  const [pending, setPending] = useState(false)
  const [providers, setProviders] = useState<Provider[]>([])
  const copy = COPY[mode]

  // Which OAuth buttons to show depends on the API's env keys, so ask the API.
  useEffect(() => {
    apiFetch<Provider[]>("/auth/providers").then(setProviders, () => setProviders([]))
  }, [])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      // The API answers with httpOnly cookies; this code never sees a token.
      const body = mode === "register" ? { displayName: name, email, password } : { email, password }
      await apiFetch(`/auth/${mode}`, { method: "POST", json: body })
      router.replace(callbackUrl)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.")
      setPending(false)
    }
  }

  return (
    <div className="space-y-6 rounded-2xl border bg-card p-6 shadow-sm">
      <h1 className="text-xl font-semibold tracking-tight">{copy.title}</h1>

      {providers.length > 0 && (
        <>
          <div className="space-y-2">
            {providers.map((provider) => (
              // A normal link: the API redirects to Google/GitHub and back, then to callbackUrl.
              <a
                key={provider.id}
                href={`${env.apiUrl}/auth/${provider.id}?returnTo=${encodeURIComponent(callbackUrl)}`}
                className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full")}
              >
                Continue with {provider.name}
              </a>
            ))}
          </div>
          <p className="text-center text-xs text-muted-foreground">or use your email</p>
        </>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        {mode === "register" && (
          <div className="space-y-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" autoComplete="name" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        )}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={mode === "register" ? 8 : 1}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby={mode === "register" ? "password-hint" : undefined}
          />
          {mode === "register" && (
            <p id="password-hint" className="text-xs text-muted-foreground">
              At least 8 characters.
            </p>
          )}
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={pending}>
          {pending ? "Please wait…" : copy.submit}
        </Button>
      </form>

      <p className="text-center text-sm text-muted-foreground">
        {copy.switchText}{" "}
        <Link href={copy.href} className="font-medium text-primary-strong underline-offset-4 hover:underline">
          {copy.switchLink}
        </Link>
      </p>
    </div>
  )
}
