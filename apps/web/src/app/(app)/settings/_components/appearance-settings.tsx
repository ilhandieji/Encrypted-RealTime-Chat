"use client"

import { CheckIcon } from "lucide-react"
import { useTheme } from "next-themes"
import { DeliveryStatus } from "@/components/relay/delivery-status"
import { ACCENT_PRESETS, useSettingsStore } from "@/stores/settings-store"
import { cn } from "@/lib/utils"
import { ChoiceGroup, SettingRow, SettingsSection } from "./settings-ui"

function ThemePreview({ mode }: { mode: "light" | "dark" | "system" }) {
  const half = (dark: boolean) => (
    <span className={cn("flex flex-1 flex-col gap-1 p-2", dark ? "bg-[oklch(0.17_0.006_60)]" : "bg-[oklch(0.97_0.004_75)]")}>
      <span className={cn("h-2 w-3/4 rounded-full", dark ? "bg-[oklch(0.3_0.008_60)]" : "bg-[oklch(0.88_0.006_75)]")} />
      <span className="ms-auto h-2 w-1/2 rounded-full bg-primary" />
      <span className={cn("h-2 w-2/3 rounded-full", dark ? "bg-[oklch(0.3_0.008_60)]" : "bg-[oklch(0.88_0.006_75)]")} />
    </span>
  )
  return (
    <span aria-hidden className="flex h-16 w-28 overflow-hidden rounded-lg border">
      {mode === "system" ? (
        <>
          {half(false)}
          {half(true)}
        </>
      ) : (
        half(mode === "dark")
      )}
    </span>
  )
}

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme()
  const accent = useSettingsStore((s) => s.accent)
  const setAccentPreset = useSettingsStore((s) => s.setAccentPreset)
  const setCustomHue = useSettingsStore((s) => s.setCustomHue)

  return (
    <>
      <SettingsSection title="Theme" description="Light, dark, or follow your device.">
        <div className="py-4">
          <ChoiceGroup
            label="Theme"
            value={(theme as "light" | "dark" | "system") ?? "system"}
            onChange={setTheme}
            options={[
              { value: "light", label: "Light", preview: <ThemePreview mode="light" /> },
              { value: "dark", label: "Dark", preview: <ThemePreview mode="dark" /> },
              { value: "system", label: "System", preview: <ThemePreview mode="system" /> },
            ]}
          />
        </div>
      </SettingsSection>

      <SettingsSection title="Accent color" description="Used for buttons, your message bubbles, badges and highlights.">
        <div className="space-y-5 py-4">
          <fieldset>
            <legend className="sr-only">Accent presets</legend>
            <div className="flex flex-wrap gap-3">
              {ACCENT_PRESETS.map((preset) => {
                const checked = accent.id === preset.id
                return (
                  <label key={preset.id} className="flex cursor-pointer flex-col items-center gap-1.5">
                    <input type="radio" name="accent" checked={checked} onChange={() => setAccentPreset(preset.id)} className="peer sr-only" />
                    <span
                      className="flex size-11 items-center justify-center rounded-full ring-offset-2 ring-offset-card peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                      style={{ backgroundColor: `oklch(0.72 ${preset.chroma} ${preset.hue})` }}
                    >
                      {checked && <CheckIcon className="size-5 text-[oklch(0.2_0.03_60)]" strokeWidth={3} />}
                    </span>
                    <span className="text-xs text-muted-foreground">{preset.label}</span>
                  </label>
                )
              })}
            </div>
          </fieldset>
          <div className="space-y-2">
            <label htmlFor="custom-hue" className="flex items-center justify-between text-sm font-medium">
              Custom hue
              <span className="text-xs font-normal text-muted-foreground tabular-nums">
                {accent.id === "custom" ? `${accent.hue}°` : "Drag to pick any color"}
              </span>
            </label>
            <input
              id="custom-hue"
              type="range"
              min={0}
              max={359}
              value={accent.hue}
              onChange={(e) => setCustomHue(Number(e.target.value))}
              className="h-3 w-full cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-primary [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow"
              style={{
                background:
                  "linear-gradient(to right in oklch longer hue, oklch(0.72 0.17 0), oklch(0.72 0.17 359))",
              }}
            />
          </div>
        </div>
        <SettingRow label="Preview" description="How a conversation looks with your choice.">
          <div className="chat-wallpaper flex w-64 flex-col gap-1.5 rounded-xl p-3 text-sm">
            <span className="w-fit rounded-2xl rounded-ss-md bg-bubble-in px-3 py-1.5 shadow-sm">Lunch tomorrow?</span>
            <span className="ms-auto flex w-fit items-end gap-1.5 rounded-2xl rounded-se-md bg-bubble-out px-3 py-1.5 text-bubble-out-foreground shadow-sm">
              Sure, 12:30
              <DeliveryStatus status="read" />
            </span>
            <span className="mt-1 w-fit rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">Button</span>
          </div>
        </SettingRow>
      </SettingsSection>
    </>
  )
}
