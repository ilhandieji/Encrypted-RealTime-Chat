import { ApiRelayClient } from "./api-client"
import type { RelayClient } from "./client"

export * from "./client"
export * from "./types"

let instance: RelayClient | undefined

/** The single place that decides which backend the UI talks to: the NestJS API. */
export function getRelayClient(): RelayClient {
  instance ??= new ApiRelayClient()
  return instance
}
