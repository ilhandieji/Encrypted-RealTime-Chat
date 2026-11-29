// Local, encrypted storage for E2EE secrets (IndexedDB). Runs inside the crypto worker.
//
// Secrets are encrypted with an AES-GCM key that is created as NON-EXTRACTABLE: the
// browser can use it, but no code (not even ours) can read its bytes. A copy of the
// IndexedDB files alone is therefore useless. Code running on this site can still
// decrypt — that is the general limit of web E2EE (see docs/privacy-model.md).

const DB_NAME = "relay-e2ee"
const STORE = "kv"
const VAULT_KEY = "vault-key"

let db: Promise<IDBDatabase> | undefined

function open(): Promise<IDBDatabase> {
  db ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return db
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const store = (await open()).transaction(STORE, mode).objectStore(STORE)
  return new Promise((resolve, reject) => {
    const request = action(store)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

let vaultKey: Promise<CryptoKey> | undefined

function key(): Promise<CryptoKey> {
  vaultKey ??= (async () => {
    const existing = await run<CryptoKey | undefined>("readonly", (s) => s.get(VAULT_KEY))
    if (existing) return existing
    const created = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"])
    await run("readwrite", (s) => s.put(created, VAULT_KEY))
    return created
  })()
  return vaultKey
}

// JSON that keeps Uint8Array and bigint values.
const replacer = (_: string, value: unknown) =>
  value instanceof Uint8Array
    ? { $bytes: Array.from(value) }
    : typeof value === "bigint"
      ? { $bigint: value.toString() }
      : value
const reviver = (_: string, value: unknown) => {
  if (value && typeof value === "object" && "$bytes" in value) return Uint8Array.from((value as { $bytes: number[] }).$bytes)
  if (value && typeof value === "object" && "$bigint" in value) return BigInt((value as { $bigint: string }).$bigint)
  return value
}

export async function sealedSet(name: string, value: unknown): Promise<void> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plain = new TextEncoder().encode(JSON.stringify(value, replacer))
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), plain))
  await run("readwrite", (s) => s.put({ iv, data }, name))
}

export async function sealedGet<T>(name: string): Promise<T | undefined> {
  const record = await run<{ iv: Uint8Array<ArrayBuffer>; data: Uint8Array<ArrayBuffer> } | undefined>("readonly", (s) => s.get(name))
  if (!record) return undefined
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: record.iv }, await key(), record.data)
  return JSON.parse(new TextDecoder().decode(plain), reviver) as T
}

/** Deletes every entry whose name starts with `prefix`. */
export async function removePrefix(prefix: string): Promise<void> {
  await run("readwrite", (s) => s.delete(IDBKeyRange.bound(prefix, `${prefix}￿`)))
}
