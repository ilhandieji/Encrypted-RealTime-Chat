"use client"

import { io, type Socket } from "socket.io-client"
import { refreshSession } from "@/lib/api"
import { env } from "@/lib/env"

/**
 * The realtime connection (Phase 5). The httpOnly cookies authenticate it; it carries
 * only small events ("envelopes waiting", presence, contact changes) — never messages.
 */
export function connectSocket(handlers: Record<string, (data: never) => void>): Socket {
  const socket = io(new URL(env.apiUrl).origin, { path: "/api/v1/socket", withCredentials: true, transports: ["websocket"] })
  // The server refuses an expired access token: refresh it once, then reconnect.
  socket.on("unauthorized", async () => {
    if (await refreshSession()) socket.connect()
  })
  for (const [event, handler] of Object.entries(handlers)) socket.on(event, handler as (data: unknown) => void)
  return socket
}
