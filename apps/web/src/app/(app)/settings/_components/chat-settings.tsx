"use client"

import { Switch } from "@/components/ui/switch"
import { useSettingsStore, type TextSize } from "@/stores/settings-store"
import { ChoiceGroup, SettingRow, SettingsSection } from "./settings-ui"

export function ChatSettings() {
  const textSize = useSettingsStore((s) => s.textSize)
  const wallpaper = useSettingsStore((s) => s.wallpaper)
  const enterToSend = useSettingsStore((s) => s.enterToSend)
  const { setTextSize, setWallpaper, setEnterToSend } = useSettingsStore.getState()

  return (
    <SettingsSection title="Chats" description="How conversations look and how you send messages.">
      <SettingRow label="Message text size" description="Applies to message bubbles and the composer.">
        <ChoiceGroup<TextSize>
          label="Message text size"
          value={textSize}
          onChange={setTextSize}
          options={[
            { value: "sm", label: "Small" },
            { value: "md", label: "Default" },
            { value: "lg", label: "Large" },
          ]}
        />
      </SettingRow>
      <SettingRow label="Chat wallpaper" description="A subtle dotted pattern behind messages." htmlFor="wallpaper">
        <Switch id="wallpaper" checked={wallpaper} onCheckedChange={setWallpaper} />
      </SettingRow>
      <SettingRow
        label="Enter sends the message"
        description={enterToSend ? "Shift + Enter adds a new line." : "Enter adds a new line; Ctrl + Enter sends."}
        htmlFor="enter-to-send"
      >
        <Switch id="enter-to-send" checked={enterToSend} onCheckedChange={setEnterToSend} />
      </SettingRow>
    </SettingsSection>
  )
}
