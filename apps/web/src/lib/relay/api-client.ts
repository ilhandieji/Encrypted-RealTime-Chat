import { ApiError, apiFetch } from "@/lib/api"
import { env } from "@/lib/env"
import { RelayError, type RelayClient, type RelayEvent, type RelayListener } from "./client"
import type { Bootstrap, Contact, Me, PresencePreference, PrivacySettings, ProfilePatch, User } from "./types"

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
  // Until sockets exist (Phase 5), the client announces the results of its own calls
  // as RelayEvents, so the store updates the same way it will with server events.
  private listeners = new Set<RelayListener>()

  subscribe(listener: RelayListener) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  private emit(event: RelayEvent) {
    for (const listener of this.listeners) listener(event)
  }

  // Contact routes answer with my row + the other user as I may see them.
  private async saveContact(path: string, init: Parameters<typeof apiFetch>[1]) {
    const { contact, user } = await call<{ contact: Contact; user: User }>(path, init)
    this.emit({ type: "user.upserted", user })
    this.emit({ type: "contact.upserted", contact })
    return contact
  }

  private async dropContact(path: string, init: Parameters<typeof apiFetch>[1], userId: string) {
    await call(path, init)
    this.emit({ type: "contact.removed", userId })
  }

  // Phase 1 — profile and privacy
  bootstrap = () => call<Bootstrap>("/me/bootstrap")
  updateProfile = (patch: ProfilePatch) => call<Me>("/me", { method: "PATCH", json: patch })
  setPresence = (preference: PresencePreference) => call<Me>("/me/presence", { method: "PATCH", json: { preference } })
  updatePrivacy = (patch: Partial<PrivacySettings>) => call<PrivacySettings>("/me/privacy", { method: "PATCH", json: patch })

  // Phase 5 — realtime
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
  sendContactRequest = (username: string) => this.saveContact("/contacts/requests", { method: "POST", json: { username } })

  async respondToRequest(userId: string, accept: boolean) {
    const path = `/contacts/requests/${encodeURIComponent(userId)}`
    if (accept) await this.saveContact(`${path}/accept`, { method: "POST" })
    else await this.dropContact(`${path}/decline`, { method: "POST" }, userId)
  }

  removeContact = (userId: string) => this.dropContact(`/contacts/${encodeURIComponent(userId)}`, { method: "DELETE" }, userId)
  blockUser = (userId: string) => this.saveContact(`/blocks/${encodeURIComponent(userId)}`, { method: "POST" })
  unblockUser = (userId: string) => this.dropContact(`/blocks/${encodeURIComponent(userId)}`, { method: "DELETE" }, userId)
}
