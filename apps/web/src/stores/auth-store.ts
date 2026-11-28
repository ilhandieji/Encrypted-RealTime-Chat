"use client"

import { create } from "zustand"
import { ApiError, apiFetch } from "@/lib/api"

export interface AuthUser {
  id: string
  email: string
  username: string
  displayName: string
}

interface AuthStore {
  status: "idle" | "loading" | "signed-in" | "error"
  user: AuthUser | null
  /** Loads the signed-in user once. A 401 (even after refresh) sends the browser to /login. */
  load(): Promise<void>
  logout(): Promise<void>
}

// A full page load on purpose (not router.push): it drops every in-memory store,
// so nothing from the previous user stays in memory.
const hardNavigate = (path: string) => window.location.assign(path)
const goToLogin = () => hardNavigate(`/login?callbackUrl=${encodeURIComponent(window.location.pathname)}`)

export const useAuthStore = create<AuthStore>()((set, get) => ({
  status: "idle",
  user: null,

  async load() {
    if (get().status !== "idle") return
    set({ status: "loading" })
    try {
      set({ status: "signed-in", user: await apiFetch<AuthUser>("/auth/me") })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return goToLogin()
      set({ status: "error" }) // API unreachable: stay, the page shows "Couldn't connect"
    }
  },

  async logout() {
    await apiFetch("/auth/logout", { method: "POST" }).catch(() => undefined)
    hardNavigate("/login")
  },
}))
