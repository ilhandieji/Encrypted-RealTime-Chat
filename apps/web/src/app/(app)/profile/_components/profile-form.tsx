"use client"

import { useState } from "react"
import { CalendarIcon, CheckIcon, Loader2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"
import { PRESENCE_OPTIONS } from "@/components/relay/app-shell/account-menu"
import { PageContainer, PageHeader } from "@/components/relay/page"
import { PresenceDot } from "@/components/relay/presence-dot"
import { AVATAR_COLORS, UserAvatar } from "@/components/relay/user-avatar"
import { useRelayStore } from "@/stores/relay-store"
import { formatJoined } from "@/lib/format"
import { RelayError } from "@/lib/relay/client"
import { cn } from "@/lib/utils"
import type { AvatarColor, Me } from "@/lib/relay/types"

const MAX_ABOUT = 140
const MAX_NAME = 40

type Draft = Pick<Me, "displayName" | "username" | "about" | "avatarColor">

export function ProfileForm() {
  const me = useRelayStore((s) => s.me)!
  const updateProfile = useRelayStore((s) => s.updateProfile)
  const setPresence = useRelayStore((s) => s.setPresence)
  const [draft, setDraft] = useState<Draft>({ displayName: me.displayName, username: me.username, about: me.about, avatarColor: me.avatarColor })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const dirty =
    draft.displayName !== me.displayName || draft.username !== me.username || draft.about !== me.about || draft.avatarColor !== me.avatarColor
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((d) => ({ ...d, [key]: value }))
    setError(null)
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    try {
      const patch = Object.fromEntries(
        (Object.keys(draft) as Array<keyof Draft>).filter((k) => draft[k] !== me[k]).map((k) => [k, draft[k]]),
      )
      await updateProfile(patch)
      toast.add({ title: "Profile updated", type: "success" })
    } catch (e) {
      setError(e instanceof RelayError ? e.message : "Couldn't save your profile. Please try again.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageContainer className="max-w-4xl">
      <PageHeader title="Profile" description="This is how other people see you on Relay." />
      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <form onSubmit={save} className="space-y-6" noValidate>
          <section className="space-y-5 rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby="identity-heading">
            <h2 id="identity-heading" className="font-semibold">Identity</h2>
            <Field id="displayName" label="Display name" hint={`${draft.displayName.length}/${MAX_NAME}`}>
              <Input id="displayName" value={draft.displayName} maxLength={MAX_NAME} onChange={(e) => set("displayName", e.target.value)} className="h-10" autoComplete="name" />
            </Field>
            <Field id="username" label="Username" hint="3–20 characters: a–z, 0–9, _ and .">
              <div className="relative">
                <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">@</span>
                <Input
                  id="username"
                  value={draft.username}
                  onChange={(e) => set("username", e.target.value.toLowerCase().replace(/\s/g, ""))}
                  className="h-10 ps-7"
                  autoCapitalize="none"
                  autoComplete="username"
                  spellCheck={false}
                />
              </div>
            </Field>
            <Field id="about" label="About" hint={`${draft.about.length}/${MAX_ABOUT}`}>
              <Textarea id="about" value={draft.about} maxLength={MAX_ABOUT} onChange={(e) => set("about", e.target.value)} placeholder="A line about you" className="min-h-20" />
            </Field>
            <fieldset>
              <legend className="mb-2 text-sm font-medium">Avatar color</legend>
              <div className="flex flex-wrap gap-2">
                {AVATAR_COLORS.map((color) => (
                  <label key={color} className="cursor-pointer">
                    <input type="radio" name="avatarColor" value={color} checked={draft.avatarColor === color} onChange={() => set("avatarColor", color as AvatarColor)} className="peer sr-only" />
                    <span className="block rounded-full ring-offset-2 ring-offset-card peer-checked:ring-2 peer-checked:ring-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                      <UserAvatar name={draft.displayName || "?"} color={color} size="md" />
                    </span>
                    <span className="sr-only">{color}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {error && (
              <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 border-t pt-5">
              <Button type="button" variant="ghost" disabled={!dirty || saving} onClick={() => setDraft({ displayName: me.displayName, username: me.username, about: me.about, avatarColor: me.avatarColor })}>
                Discard
              </Button>
              <Button type="submit" disabled={!dirty || saving}>
                {saving && <Loader2Icon className="animate-spin" />}
                Save changes
              </Button>
            </div>
          </section>

          <section className="rounded-2xl border bg-card p-5 sm:p-6" aria-labelledby="status-heading">
            <h2 id="status-heading" className="font-semibold">Status</h2>
            <p className="mb-4 text-sm text-muted-foreground">Saved instantly. Do not disturb also silences in-app notifications.</p>
            <div role="radiogroup" aria-labelledby="status-heading" className="grid gap-2 sm:grid-cols-2">
              {PRESENCE_OPTIONS.map((option) => {
                const checked = me.presencePreference === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    onClick={() => void setPresence(option.value)}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border p-3 text-start outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                      checked && "border-primary bg-primary-soft hover:bg-primary-soft",
                    )}
                  >
                    <PresenceDot presence={option.dot} size="md" className="ring-card" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium">{option.label}</span>
                      <span className="block text-xs text-muted-foreground">{option.hint}</span>
                    </span>
                    {checked && <CheckIcon className="size-4 text-primary-strong" />}
                  </button>
                )
              })}
            </div>
          </section>
        </form>

        <aside aria-label="Preview" className="lg:sticky lg:top-0 lg:self-start">
          <p className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">Preview</p>
          <div className="overflow-hidden rounded-2xl border bg-card">
            <div className="h-16 bg-primary-soft" />
            <div className="-mt-10 flex flex-col items-center gap-2 px-5 pb-5 text-center">
              <UserAvatar name={draft.displayName || "?"} color={draft.avatarColor} size="xl" presence={me.presence} className="rounded-full ring-4 ring-card" />
              <div>
                <p className="text-lg font-semibold">{draft.displayName || "Your name"}</p>
                <p className="text-sm text-muted-foreground">@{draft.username || "username"}</p>
              </div>
              <p className="text-sm">{draft.about || <span className="text-muted-foreground italic">No bio yet</span>}</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarIcon className="size-3.5" /> Member since {formatJoined(me.joinedAt)}
              </p>
            </div>
          </div>
        </aside>
      </div>
    </PageContainer>
  )
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        {hint && <span className="text-xs text-muted-foreground tabular-nums">{hint}</span>}
      </div>
      {children}
    </div>
  )
}
