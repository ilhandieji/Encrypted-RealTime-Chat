"use client"

import { toast } from "@/components/ui/toast"
import { RelayError } from "@/lib/relay/client"

/**
 * Runs a store action and reports the outcome as a toast.
 * Returns the result, or undefined when it failed (the error is already shown).
 */
export async function runAction<T>(action: Promise<T>, success?: string): Promise<T | undefined> {
  try {
    const result = await action
    if (success) toast.add({ title: success, type: "success" })
    return result
  } catch (error) {
    toast.add({
      title: error instanceof RelayError ? error.message : "Something went wrong. Please try again.",
      type: "error",
    })
    return undefined
  }
}
