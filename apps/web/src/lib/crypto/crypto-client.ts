"use client"

import type { CryptoOperations } from "./crypto.worker"

type Op = keyof CryptoOperations
type Result<K extends Op> = Awaited<ReturnType<CryptoOperations[K]>>

let worker: Worker | undefined
let nextId = 0
const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>()

function getWorker() {
  if (worker) return worker
  worker = new Worker(new URL("./crypto.worker.ts", import.meta.url), { type: "module" })
  worker.onmessage = (event: MessageEvent<{ id: number; ok: boolean; result?: unknown; error?: string }>) => {
    const { id, ok, result, error } = event.data
    const call = pending.get(id)
    pending.delete(id)
    if (ok) call?.resolve(result)
    else call?.reject(new Error(error))
  }
  return worker
}

/** Runs one crypto operation in the worker: `cryptoCall("getDevice", userId)`. */
export function cryptoCall<K extends Op>(op: K, ...args: Parameters<CryptoOperations[K]>): Promise<Result<K>> {
  const id = ++nextId
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject })
    getWorker().postMessage({ id, op, args })
  })
}
