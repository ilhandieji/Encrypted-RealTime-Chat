"use client"

import { create } from "zustand"
import { ensureDevice } from "@/lib/crypto/device-setup"
import { getRelayClient } from "@/lib/relay"

interface DeviceStore {
  status: "idle" | "setting-up" | "ready" | "error"
  deviceId: string | null
  error: string | null
  /** Registers this browser as an E2EE device (once per page load). */
  ensure(userId: string): Promise<void>
}

export const useDeviceStore = create<DeviceStore>()((set, get) => ({
  status: "idle",
  deviceId: null,
  error: null,

  async ensure(userId) {
    if (get().status !== "idle") return
    set({ status: "setting-up" })
    try {
      set({ status: "ready", deviceId: await ensureDevice(userId), error: null })
      getRelayClient().deviceReady()
    } catch (error) {
      set({ status: "error", error: error instanceof Error ? error.message : "Could not set up encryption keys" })
    }
  },
}))
