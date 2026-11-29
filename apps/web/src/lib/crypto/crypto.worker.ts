// The crypto worker: all MLS work and all private keys live in this separate thread.
// The page talks to it only through crypto-client.ts.
import * as deviceKeys from "./device-keys"
import * as groups from "./groups"
import * as history from "./history"

const operations = {
  getDevice: deviceKeys.getDevice,
  createDevice: deviceKeys.createDevice,
  setDeviceId: deviceKeys.setDeviceId,
  signAttach: deviceKeys.signAttach,
  makeKeyPackages: deviceKeys.makeKeyPackages,
  forget: deviceKeys.forget,
  ...groups,
  ...history,
}
export type CryptoOperations = typeof operations

interface Request {
  id: number
  op: keyof CryptoOperations
  args: unknown[]
}

self.onmessage = async (event: MessageEvent<Request>) => {
  const { id, op, args } = event.data
  try {
    const fn = operations[op] as (...a: unknown[]) => Promise<unknown>
    self.postMessage({ id, ok: true, result: await fn(...args) })
  } catch (error) {
    self.postMessage({ id, ok: false, error: error instanceof Error ? error.message : String(error) })
  }
}
