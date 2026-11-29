"use client"

import { Suspense, useEffect } from "react"
import { useAuthStore } from "@/stores/auth-store"
import { useDeviceStore } from "@/stores/device-store"
import { useRelayStore } from "@/stores/relay-store"
import { BottomNav, BottomNavView } from "./bottom-nav"
import { NavRail, NavRailView } from "./nav-rail"
import { NotificationBridge } from "./notification-bridge"

/**
 * Client shell for every signed-in page. It always renders navigation and {children};
 * data views show their own skeletons until the RelayClient bootstrap is done.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const inConversation = useRelayStore((s) => s.activeChatId !== null)
  // Who is signed in (redirects to /login if the session is gone).
  useEffect(() => void useAuthStore.getState().load(), [])
  // Once we know who is signed in, make sure this browser is an E2EE device.
  const userId = useAuthStore((s) => s.user?.id)
  useEffect(() => {
    if (userId) void useDeviceStore.getState().ensure(userId)
  }, [userId])
  // init() subscribes to realtime events and returns the unsubscribe function.
  useEffect(() => useRelayStore.getState().init(), [])

  return (
    <div className="group/shell flex h-dvh w-full overflow-hidden">
      <NotificationBridge />
      {/* Active-link state needs the URL (runtime data) → its own small Suspense boundary. */}
      <Suspense fallback={<NavRailView pathname={null} />}>
        <NavRail />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <main id="main" className="flex min-h-0 flex-1 flex-col">
          {children}
        </main>
        {/* Hidden while a conversation is open on mobile (WhatsApp-style). */}
        <div className={inConversation ? "hidden" : "group-has-[[data-conversation-loading]]/shell:hidden"}>
          <Suspense fallback={<BottomNavView pathname={null} />}>
            <BottomNav />
          </Suspense>
        </div>
      </div>
    </div>
  )
}
