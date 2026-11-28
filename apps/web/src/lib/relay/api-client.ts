import { ApiError, apiFetch } from "@/lib/api"
import { env } from "@/lib/env"
import { RelayError, type RelayClient } from "./client"
import type { Bootstrap, Me, PresencePreference, PrivacySettings, ProfilePatch } from "./types"

const CODES: Record<number, RelayError["code"]> = { 400: "VALIDATION", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT" }

/** Calls the API and turns its errors into RelayError, whose message the UI shows. */
async function call<T>(path: string, init?: Parameters<typeof apiFetch>[1]): Promise<T> {
  try {
    return await apiFetch<T>(path, init)
  } catch (error) {
    if (error instanceof ApiError && CODES[error.status]) throw new RelayError(CODES[error.status]!, error.message)
    throw error
  }
}

// Every call that has no API endpoint yet fails the same way (see BACKEND_ROADMAP.md).
const notImplemented = (name: string) => () =>
  Promise.reject(new RelayError("NOT_FOUND", `${name}: not implemented yet (API ${env.apiUrl})`))

/**
 * Talks to the NestJS API with `apiFetch` (httpOnly cookies, automatic refresh).
 * Methods are filled in phase by phase, following BACKEND_ROADMAP.md.
 */
export class ApiRelayClient implements RelayClient {
  // Phase 1 — profile and privacy
  bootstrap = () => call<Bootstrap>("/me/bootstrap")
  updateProfile = (patch: ProfilePatch) => call<Me>("/me", { method: "PATCH", json: patch })
  setPresence = (preference: PresencePreference) => call<Me>("/me/presence", { method: "PATCH", json: { preference } })
  updatePrivacy = (patch: Partial<PrivacySettings>) => call<PrivacySettings>("/me/privacy", { method: "PATCH", json: patch })

  // Phase 5 — realtime
  subscribe() {
    return () => {}
  }
  setTyping() {}

  // Phase 4 — encrypted conversations
  sendMessage = notImplemented("sendMessage")
  editMessage = notImplemented("editMessage")
  deleteMessage = notImplemented("deleteMessage")
  toggleReaction = notImplemented("toggleReaction")
  markRead = notImplemented("markRead")
  openDirectChat = notImplemented("openDirectChat")
  createGroup = notImplemented("createGroup")
  leaveOrDeleteChat = notImplemented("leaveOrDeleteChat")

  // Phase 6 — stored on the device
  updateChatFlags = notImplemented("updateChatFlags")
  markUnread = notImplemented("markUnread")

  // Phase 2 — contacts
  sendContactRequest = notImplemented("sendContactRequest")
  respondToRequest = notImplemented("respondToRequest")
  removeContact = notImplemented("removeContact")
  blockUser = notImplemented("blockUser")
  unblockUser = notImplemented("unblockUser")
}
