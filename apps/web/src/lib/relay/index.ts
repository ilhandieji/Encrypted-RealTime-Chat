import type { RelayClient } from "./client"
import { MockRelayClient } from "./mock/mock-client"

export * from "./client"
export * from "./types"

let instance: RelayClient | undefined

/**
 * The single place that decides which backend the UI talks to.
 * Today: an in-memory mock. Later: an HTTP + Socket.IO client for the NestJS API
 * (base URL from `env.apiUrl` in src/lib/env.ts) implementing the same interface.
 */
export function getRelayClient(): RelayClient {
  instance ??= new MockRelayClient()
  return instance
}
