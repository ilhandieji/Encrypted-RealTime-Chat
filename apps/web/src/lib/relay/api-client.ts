import { env } from "@/lib/env"
import { RelayError, type RelayClient } from "./client"

// Every call that has no API endpoint yet fails the same way. The store turns a failed
// bootstrap into the "Couldn't connect" screen (see components/relay/require-ready.tsx).
const notImplemented = (name: string) => () =>
  Promise.reject(new RelayError("NOT_FOUND", `${name}: not implemented yet (API ${env.apiUrl})`))

/**
 * Talks to the NestJS API. Today it is a stub: implement each method with `fetch`
 * against `env.apiUrl` (and Socket.IO for `subscribe`) as the endpoints are built.
 */
export class ApiRelayClient implements RelayClient {
  readonly baseUrl = env.apiUrl

  bootstrap = notImplemented("bootstrap")
  subscribe() {
    return () => {}
  }

  sendMessage = notImplemented("sendMessage")
  editMessage = notImplemented("editMessage")
  deleteMessage = notImplemented("deleteMessage")
  toggleReaction = notImplemented("toggleReaction")
  markRead = notImplemented("markRead")
  setTyping() {}

  openDirectChat = notImplemented("openDirectChat")
  createGroup = notImplemented("createGroup")
  updateChatFlags = notImplemented("updateChatFlags")
  markUnread = notImplemented("markUnread")
  leaveOrDeleteChat = notImplemented("leaveOrDeleteChat")

  sendContactRequest = notImplemented("sendContactRequest")
  respondToRequest = notImplemented("respondToRequest")
  removeContact = notImplemented("removeContact")
  blockUser = notImplemented("blockUser")
  unblockUser = notImplemented("unblockUser")

  updateProfile = notImplemented("updateProfile")
  setPresence = notImplemented("setPresence")
  setReadReceipts() {}
}
