"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { BanIcon, CalendarIcon, MessageCircleIcon, ShieldAlertIcon, ShieldCheckIcon, UserMinusIcon, UserPlusIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useRelayStore } from "@/stores/relay-store"
import { formatJoined, formatLastSeen } from "@/lib/format"
import { PRESENCE_LABEL } from "@/lib/relay/selectors"
import { runAction } from "@/lib/run-action"
import type { User } from "@/lib/relay/types"
import { getVerified } from "@/lib/crypto/safety-number"
import { ConfirmDialog } from "./confirm-dialog"
import { SafetyNumberDetails, useSafetyNumber } from "./safety-number"
import { UserAvatar } from "./user-avatar"

export function presenceLine(user: User) {
  return user.presence === "offline" ? formatLastSeen(user.lastSeenAt) : PRESENCE_LABEL[user.presence]
}

/** Profile card for another user, with contact actions. Used in chat info and on Contacts. */
export function UserProfilePanel({ user, showMessageButton = true, onNavigate }: { user: User; showMessageButton?: boolean; onNavigate?: () => void }) {
  const router = useRouter()
  const contact = useRelayStore((s) => s.contacts[user.id])
  const store = useRelayStore.getState
  const [confirm, setConfirm] = useState<"block" | "remove" | null>(null)
  const status = contact?.status
  const meId = useRelayStore((s) => s.me?.id)
  const [showSafety, setShowSafety] = useState(false)
  const [verifiedVersion, setVerifiedVersion] = useState(0)
  const safety = useSafetyNumber(meId, user, status === "friend")
  const verified = meId && safety ? getVerified(meId, user.id) : null
  void verifiedVersion // re-read localStorage after (un)verifying
  const safetyState = !safety ? null : !verified ? "unverified" : verified === safety.digits ? "verified" : "changed"

  async function message() {
    const chatId = await runAction(store().openDirectChat(user.id))
    if (!chatId) return
    onNavigate?.()
    router.push(`/chats/${chatId}`)
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <UserAvatar name={user.displayName} color={user.avatarColor} size="2xl" presence={status === "blocked" ? undefined : user.presence} />
      <div className="space-y-0.5">
        <h2 className="text-xl font-semibold tracking-tight">{user.displayName}</h2>
        <p className="text-sm text-muted-foreground">@{user.username}</p>
        {status !== "blocked" && <p className="text-sm text-muted-foreground">{presenceLine(user)}</p>}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {showMessageButton && status === "friend" && (
          <Button onClick={() => void message()}>
            <MessageCircleIcon /> Message
          </Button>
        )}
        {status === "incoming" && (
          <Button onClick={() => void runAction(store().respondToRequest(user.id, true), "Request accepted")}>
            <UserPlusIcon /> Accept request
          </Button>
        )}
        {!status && (
          <Button onClick={() => void runAction(store().sendContactRequest(user.username), "Request sent")}>
            <UserPlusIcon /> Add contact
          </Button>
        )}
        {status === "outgoing" && <p className="text-sm text-muted-foreground">Request pending</p>}
      </div>

      <dl className="w-full space-y-3 rounded-2xl bg-muted/60 p-4 text-start text-sm">
        <div>
          <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">About</dt>
          <dd className="mt-0.5">{user.about || <span className="text-muted-foreground italic">No bio yet</span>}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Member since</dt>
          <dd className="mt-0.5 flex items-center gap-1.5">
            <CalendarIcon className="size-3.5 text-muted-foreground" /> {formatJoined(user.joinedAt)}
          </dd>
        </div>
      </dl>

      {safetyState && (
        <button
          type="button"
          onClick={() => setShowSafety((open) => !open)}
          aria-expanded={showSafety}
          className={
            safetyState === "changed"
              ? "flex w-full items-center gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-start text-sm"
              : "flex w-full items-center gap-3 rounded-2xl border p-3 text-start text-sm hover:bg-muted/60"
          }
        >
          {safetyState === "changed" ? <ShieldAlertIcon className="size-5 shrink-0 text-destructive" /> : <ShieldCheckIcon className="size-5 shrink-0 text-presence-online" />}
          <span>
            <span className="block font-medium">
              {safetyState === "verified" ? "Safety number verified" : safetyState === "changed" ? "Safety number changed" : "Verify safety number"}
            </span>
            <span className="block text-muted-foreground">
              {safetyState === "changed" ? `${user.displayName}'s devices changed since you verified. Check again.` : "End-to-end encrypted. Compare numbers to be sure."}
            </span>
          </span>
        </button>
      )}

      {showSafety && meId && safety && (
        <SafetyNumberDetails
          meId={meId}
          user={user}
          digits={safety.digits}
          theirDevices={safety.theirDevices}
          verified={safetyState === "verified"}
          onVerifiedChange={() => setVerifiedVersion((v) => v + 1)}
        />
      )}

      <div className="flex w-full flex-col gap-1">
        {status === "blocked" ? (
          <Button variant="ghost" className="justify-start" onClick={() => void runAction(store().unblockUser(user.id), `${user.displayName} unblocked`)}>
            <ShieldCheckIcon /> Unblock {user.displayName}
          </Button>
        ) : (
          <Button variant="ghost" className="justify-start text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirm("block")}>
            <BanIcon /> Block {user.displayName}
          </Button>
        )}
        {status === "friend" && (
          <Button variant="ghost" className="justify-start text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => setConfirm("remove")}>
            <UserMinusIcon /> Remove contact
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={confirm === "block"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Block ${user.displayName}?`}
        description="They won't be able to message you or send contact requests. They won't be told you blocked them."
        confirmLabel="Block"
        destructive
        onConfirm={() => runAction(store().blockUser(user.id), `${user.displayName} blocked`)}
      />
      <ConfirmDialog
        open={confirm === "remove"}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={`Remove ${user.displayName}?`}
        description="You'll keep your chat history, but you'll need to send a new request to message them again."
        confirmLabel="Remove"
        destructive
        onConfirm={() => runAction(store().removeContact(user.id), "Contact removed")}
      />
    </div>
  )
}
