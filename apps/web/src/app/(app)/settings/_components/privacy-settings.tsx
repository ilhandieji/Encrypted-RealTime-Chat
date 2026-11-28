"use client"

import Link from "next/link"
import { ArrowRightIcon } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import { useContactsByStatus } from "@/hooks/use-relay"
import { useSettingsStore, type Audience } from "@/stores/settings-store"
import { ChoiceGroup, SettingRow, SettingsSection } from "./settings-ui"

export function PrivacySettings() {
  const privacy = useSettingsStore((s) => s.privacy)
  const setPrivacy = useSettingsStore((s) => s.setPrivacy)
  const blocked = useContactsByStatus("blocked")

  return (
    <>
      <SettingsSection title="Who can see my activity">
        <SettingRow label="Last seen & online" description="Who sees when you're online or were last active.">
          <ChoiceGroup<Audience>
            label="Last seen and online"
            value={privacy.lastSeen}
            onChange={(lastSeen) => setPrivacy({ lastSeen })}
            options={[
              { value: "everyone", label: "Everyone" },
              { value: "contacts", label: "My contacts" },
              { value: "nobody", label: "Nobody" },
            ]}
          />
        </SettingRow>
        <SettingRow
          label="Read receipts"
          description="When off, people won't see that you read their messages — and you won't see theirs either."
          htmlFor="read-receipts"
        >
          <Switch id="read-receipts" checked={privacy.readReceipts} onCheckedChange={(readReceipts) => setPrivacy({ readReceipts })} />
        </SettingRow>
      </SettingsSection>

      <SettingsSection title="Contacts">
        <SettingRow label="Who can send me contact requests">
          <ChoiceGroup
            label="Who can send contact requests"
            value={privacy.contactRequests}
            onChange={(contactRequests) => setPrivacy({ contactRequests })}
            options={[
              { value: "everyone", label: "Everyone" },
              { value: "nobody", label: "Nobody" },
            ]}
          />
        </SettingRow>
        <SettingRow label="Blocked contacts" description={blocked.length === 0 ? "You haven't blocked anyone." : `${blocked.length} blocked`}>
          <Link
            href="/contacts?tab=blocked"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
          >
            Manage <ArrowRightIcon className="size-4" />
          </Link>
        </SettingRow>
      </SettingsSection>
    </>
  )
}
