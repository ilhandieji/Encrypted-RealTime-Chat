"use client"

import { RefreshCwIcon, WifiOffIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuthStore } from "@/stores/auth-store"
import { useRelayStore } from "@/stores/relay-store"

/**
 * Renders children once the RelayClient bootstrap finished. Each data view decides its own
 * skeleton, so layouts can always render {children} (Next.js instant-navigation friendly).
 */
export function RequireReady({ children, fallback }: { children: React.ReactNode; fallback?: React.ReactNode }) {
  const status = useRelayStore((s) => s.status)
  if (status === "error") return <ConnectionError />
  if (status !== "ready") return fallback ?? <PageSkeleton />
  return children
}

function ConnectionError() {
  const user = useAuthStore((s) => s.user)
  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      <WifiOffIcon className="size-8 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">Couldn&apos;t connect to Relay.</p>
      {user && <p className="text-xs text-muted-foreground">Signed in as {user.email}</p>}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => window.location.reload()}>
          <RefreshCwIcon /> Try again
        </Button>
        <Button variant="ghost" onClick={() => void useAuthStore.getState().logout()}>
          Sign out
        </Button>
      </div>
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="mx-auto w-full max-w-4xl space-y-6 p-4 sm:p-8">
      <Skeleton className="h-8 w-48 rounded-lg" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-2xl" />
    </div>
  )
}

export function ListSkeleton({ rows = 7 }: { rows?: number }) {
  return (
    <ul aria-busy="true" aria-label="Loading" className="space-y-1 px-2">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-3 py-2.5">
          <Skeleton className="size-12 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/2 rounded" />
            <Skeleton className="h-3 w-4/5 rounded" />
          </div>
        </li>
      ))}
    </ul>
  )
}
