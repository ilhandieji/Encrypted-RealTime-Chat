"use client"

import { useEffect } from "react"
import { ThemeProvider } from "next-themes"
import { Toaster } from "@/components/ui/toast"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useSettingsStore } from "@/stores/settings-store"
import { getRelayClient } from "@/lib/relay"

/** Keeps <html> in sync with the saved accent color and message text size. */
function SettingsSync() {
  const accent = useSettingsStore((s) => s.accent)
  const textSize = useSettingsStore((s) => s.textSize)
  const readReceipts = useSettingsStore((s) => s.privacy.readReceipts)

  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty("--accent-h", String(accent.hue))
    root.style.setProperty("--accent-c", String(accent.chroma))
  }, [accent])

  useEffect(() => {
    document.documentElement.dataset.textSize = textSize
  }, [textSize])

  // Privacy setting that the backend needs to know about.
  useEffect(() => {
    getRelayClient().setReadReceipts(readReceipts)
  }, [readReceipts])

  return null
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <TooltipProvider delay={400}>
        <Toaster>
          <SettingsSync />
          {children}
        </Toaster>
      </TooltipProvider>
    </ThemeProvider>
  )
}
