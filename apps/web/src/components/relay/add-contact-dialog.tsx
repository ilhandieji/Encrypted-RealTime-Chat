"use client"

import { useState } from "react"
import { AtSignIcon, CheckCircle2Icon, Loader2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { useRelayStore } from "@/stores/relay-store"
import { RelayError } from "@/lib/relay/client"

export function AddContactDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">{open && <AddContactForm onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  )
}

function AddContactForm({ onDone }: { onDone: () => void }) {
  const sendContactRequest = useRelayStore((s) => s.sendContactRequest)
  const [username, setUsername] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setPending(true)
    setError(null)
    try {
      await sendContactRequest(username)
      setSentTo(username.trim().replace(/^@/, "").toLowerCase())
    } catch (e) {
      setError(e instanceof RelayError ? e.message : "Something went wrong. Please try again.")
    } finally {
      setPending(false)
    }
  }

  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <CheckCircle2Icon className="size-10 text-presence-online" />
        <DialogTitle className="text-base font-semibold">Request sent</DialogTitle>
        <DialogDescription className="text-sm">
          We&apos;ll let you know when @{sentTo} accepts. You can see it under Contacts → Pending.
        </DialogDescription>
        <Button onClick={onDone} className="mt-2">
          Done
        </Button>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle className="text-base font-semibold">Add a contact</DialogTitle>
        <DialogDescription className="text-sm">
          Send a contact request by username. Once they accept, you can chat.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-1.5">
        <label htmlFor="contact-username" className="text-sm font-medium">
          Username
        </label>
        <div className="relative">
          <AtSignIcon aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="contact-username"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value)
              setError(null)
            }}
            placeholder="username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={!!error}
            aria-describedby={error ? "contact-username-error" : "contact-username-hint"}
            className="h-10 ps-9"
            autoFocus
          />
        </div>
        {error ? (
          <p id="contact-username-error" role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : (
          <p id="contact-username-hint" className="text-xs text-muted-foreground">
            Demo users you can add: <span className="font-medium text-foreground">julia</span>,{" "}
            <span className="font-medium text-foreground">ethan</span>, <span className="font-medium text-foreground">mina</span>
          </p>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending || !username.trim()}>
          {pending && <Loader2Icon className="animate-spin" />}
          Send request
        </Button>
      </DialogFooter>
    </form>
  )
}
