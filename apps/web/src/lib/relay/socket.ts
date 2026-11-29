"use client"

import { io, type Socket } from "socket.io-client"
import { apiFetch, refreshSession } from "@/lib/api"
import { env } from "@/lib/env"

/**
 * The realtime connection (Phase 5). The httpOnly cookies authenticate it when the socket
 * host shares the site's domain; otherwise a 60-second socket-only token, fetched before
 * every (re)connect, does. It carries only small events ("envelopes waiting", presence,
 * contact changes) — never messages.
 */
export function connectSocket(handlers: Record<string, (data: never) => void>): Socket {
  const socket = io(env.socketUrl, {
    path: "/api/v1/socket",
    withCredentials: true,
    transports: ["websocket"],
    auth: (send) => {
      apiFetch<{ token: string }>("/auth/socket-token")
        .then(({ token }) => send({ token }))
        .catch(() => send({}))
    },
  })
  // The server refuses an expired access token: refresh it once, then reconnect.
  socket.on("unauthorized", async () => {
    if (await refreshSession()) socket.connect()
  })
  for (const [event, handler] of Object.entries(handlers)) socket.on(event, handler as (data: unknown) => void)
  return socket
}
