"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export const SETTINGS_STORAGE_KEY = "relay-settings";

export const ACCENT_PRESETS = [
  { id: "orange", label: "Orange", hue: 48, chroma: 0.18 },
  { id: "rose", label: "Rose", hue: 12, chroma: 0.19 },
  { id: "violet", label: "Violet", hue: 295, chroma: 0.17 },
  { id: "blue", label: "Blue", hue: 255, chroma: 0.16 },
  { id: "teal", label: "Teal", hue: 190, chroma: 0.12 },
  { id: "green", label: "Green", hue: 150, chroma: 0.17 },
] as const;

export type AccentPresetId = (typeof ACCENT_PRESETS)[number]["id"];
export type AccentId = AccentPresetId | "custom";
export type TextSize = "sm" | "md" | "lg";
import type { Audience, PrivacySettings } from "@/lib/relay/types";

export type { Audience };

export interface SettingsState {
  accent: { id: AccentId; hue: number; chroma: number };
  textSize: TextSize;
  wallpaper: boolean;
  enterToSend: boolean;
  notifications: {
    inApp: boolean;
    preview: boolean;
    groups: boolean;
    desktop: boolean;
  };
  /** A local copy of the server settings (the API is the source of truth). */
  privacy: PrivacySettings;
}

interface SettingsActions {
  setAccentPreset(id: AccentPresetId): void;
  setCustomHue(hue: number): void;
  setTextSize(size: TextSize): void;
  setWallpaper(on: boolean): void;
  setEnterToSend(on: boolean): void;
  setNotifications(patch: Partial<SettingsState["notifications"]>): void;
  setPrivacy(patch: Partial<SettingsState["privacy"]>): void;
  reset(): void;
}

const CUSTOM_CHROMA = 0.17;

export const DEFAULT_SETTINGS: SettingsState = {
  accent: { id: "orange", hue: 48, chroma: 0.18 },
  textSize: "md",
  wallpaper: true,
  enterToSend: true,
  notifications: { inApp: true, preview: true, groups: true, desktop: false },
  privacy: {
    lastSeen: "everyone",
    readReceipts: true,
    contactRequests: "everyone",
  },
};

export const useSettingsStore = create<SettingsState & SettingsActions>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      setAccentPreset: (id) => {
        const preset = ACCENT_PRESETS.find((p) => p.id === id);
        if (preset)
          set({ accent: { id, hue: preset.hue, chroma: preset.chroma } });
      },
      setCustomHue: (hue) =>
        set({
          accent: {
            id: "custom",
            hue: Math.round(hue) % 360,
            chroma: CUSTOM_CHROMA,
          },
        }),
      setTextSize: (textSize) => set({ textSize }),
      setWallpaper: (wallpaper) => set({ wallpaper }),
      setEnterToSend: (enterToSend) => set({ enterToSend }),
      setNotifications: (patch) =>
        set((s) => ({ notifications: { ...s.notifications, ...patch } })),
      setPrivacy: (patch) =>
        set((s) => ({ privacy: { ...s.privacy, ...patch } })),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    { name: SETTINGS_STORAGE_KEY, version: 1 },
  ),
);

/**
 * Runs in <head> before React hydrates so the saved accent / text size apply on the
 * first paint (no orange flash for someone who picked blue). Kept dependency-free.
 */
export const SETTINGS_BOOT_SCRIPT = `(function(){try{var s=JSON.parse(localStorage.getItem(${JSON.stringify(
  SETTINGS_STORAGE_KEY,
)})||"{}").state||{};var r=document.documentElement;if(s.accent){r.style.setProperty("--accent-h",String(s.accent.hue));r.style.setProperty("--accent-c",String(s.accent.chroma));}if(s.textSize)r.dataset.textSize=s.textSize;}catch(e){}})();`;
