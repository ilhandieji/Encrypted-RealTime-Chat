// MLS groups (one per conversation). Runs ONLY inside the crypto worker.
// Group state = the secrets for a conversation; it is saved encrypted in the vault
// after every change, so a reload continues where it stopped.
import {
  type ClientState,
  createApplicationMessage,
  createCommit,
  createGroup,
  decodeGroupState,
  decodeMlsMessage,
  defaultCapabilities,
  emptyPskIndex,
  encodeGroupState,
  encodeMlsMessage,
  generateKeyPackageWithKey,
  joinGroup,
  type Proposal,
  processPrivateMessage,
} from "ts-mls"
import { defaultClientConfig } from "ts-mls/clientConfig.js"
import { decodeKeyPackageRef } from "./key-package-ref"
import { keyPackageName, requireDevice, type StoredKeyPackage } from "./device-keys"
import { fromBase64url, toBase64url } from "./encoding"
import { credentialIdentity, suite } from "./mls"
import { removePrefix, sealedGet, sealedSet } from "./vault"

const IDENTITY = /^relay:([^:]+):([^:]+)$/

// Only Relay device credentials may be members of a group.
const clientConfig = {
  ...defaultClientConfig,
  authService: {
    async validateCredential(credential: { credentialType: string; identity?: Uint8Array }) {
      return credential.credentialType === "basic" && !!credential.identity && IDENTITY.test(new TextDecoder().decode(credential.identity))
    },
  },
} as typeof defaultClientConfig

const stateName = (userId: string, groupId: string) => `group:${userId}:${groupId}`
const pendingName = (userId: string, groupId: string) => `pending:${userId}:${groupId}`

async function load(name: string): Promise<ClientState | null> {
  const bytes = await sealedGet<Uint8Array>(name)
  const decoded = bytes ? decodeGroupState(bytes, 0) : undefined
  return decoded ? { ...decoded[0], clientConfig } : null
}
const save = (name: string, state: ClientState) => sealedSet(name, encodeGroupState(state))

async function requireState(userId: string, groupId: string) {
  const state = await load(stateName(userId, groupId))
  if (!state) throw new Error("This device is not in that conversation yet")
  return state
}

const decode = (text: string) => {
  const message = decodeMlsMessage(fromBase64url(text), 0)?.[0]
  if (!message) throw new Error("Invalid MLS message")
  return message
}

function addProposals(keyPackages: string[]): Proposal[] {
  return keyPackages.map((text) => {
    const message = decode(text)
    if (message.wireformat !== "mls_key_package") throw new Error("Expected a KeyPackage")
    return { proposalType: "add", add: { keyPackage: message.keyPackage } }
  })
}

/** Creates a new group containing this device and the devices of the claimed KeyPackages. */
export async function mlsCreate(userId: string, groupId: string, keyPackages: string[]) {
  const device = await requireDevice(userId)
  if (!device.deviceId) throw new Error("Device is not registered")
  const impl = await suite()
  const own = await generateKeyPackageWithKey(
    { credentialType: "basic", identity: new TextEncoder().encode(credentialIdentity(userId, device.deviceId)) },
    defaultCapabilities(),
    { notBefore: BigInt(0), notAfter: BigInt(Math.floor(Date.now() / 1000) + 86_400) },
    [],
    { publicKey: device.publicKey, signKey: device.signKey },
    impl,
  )
  const initial = await createGroup(fromBase64url(groupId), own.publicPackage, own.privatePackage, [], impl, clientConfig)
  // ratchetTreeExtension: the Welcome carries the tree, so joiners need nothing else.
  const result = await createCommit({ state: initial, cipherSuite: impl }, { extraProposals: addProposals(keyPackages), ratchetTreeExtension: true })
  await save(stateName(userId, groupId), result.newState)
  return {
    epoch: Number(result.newState.groupContext.epoch),
    welcome: toBase64url(encodeMlsMessage({ welcome: result.welcome!, wireformat: "mls_welcome", version: "mls10" })),
  }
}

/** Joins a group from a Welcome addressed to one of this device's KeyPackages. */
export async function mlsJoin(userId: string, welcomeText: string) {
  const message = decode(welcomeText)
  if (message.wireformat !== "mls_welcome") throw new Error("Expected a Welcome")
  const impl = await suite()
  for (const secret of message.welcome.secrets) {
    const name = keyPackageName(userId, decodeKeyPackageRef(secret.newMember))
    const stored = await sealedGet<StoredKeyPackage>(name)
    if (!stored) continue
    const keyPackage = decodeMlsMessage(stored.keyPackage, 0)?.[0]
    if (keyPackage?.wireformat !== "mls_key_package") continue
    const state = await joinGroup(message.welcome, keyPackage.keyPackage, stored.privatePackage, emptyPskIndex, impl, undefined, undefined, clientConfig)
    const groupId = toBase64url(state.groupContext.groupId)
    await save(stateName(userId, groupId), state)
    if (!stored.lastResort) await removePrefix(name) // one-time keys are used only once
    return { groupId, epoch: Number(state.groupContext.epoch) }
  }
  throw new Error("This Welcome is not for this device")
}

/**
 * Encrypts `payload` (a JSON string) for the group. The payload is also signed with this
 * device's key: MLS hides which member sent a message, and the receivers use the
 * signature to know (and prove) the sender.
 */
export async function mlsEncrypt(userId: string, groupId: string, payload: string) {
  const device = await requireDevice(userId)
  const impl = await suite()
  const signature = await impl.signature.sign(device.signKey, signedBytes(groupId, payload))
  const inner = padToBucket({ p: payload, s: toBase64url(signature) })
  const result = await createApplicationMessage(await requireState(userId, groupId), inner, impl)
  await save(stateName(userId, groupId), result.newState)
  return toBase64url(encodeMlsMessage({ privateMessage: result.privateMessage, wireformat: "mls_private_message", version: "mls10" }))
}

function members(state: ClientState) {
  return state.ratchetTree.flatMap((node, index) => {
    if (node?.nodeType !== "leaf") return []
    const match = IDENTITY.exec(new TextDecoder().decode((node.leaf.credential as { identity: Uint8Array }).identity))
    return match ? [{ userId: match[1]!, deviceId: match[2]!, leafIndex: index / 2, signaturePublicKey: node.leaf.signaturePublicKey }] : []
  })
}

// What a device signs: the conversation's group id AND the payload. Binding the group id
// means a member who is in two conversations with you cannot copy your signed message
// from one conversation into the other and make it look like you wrote it there.
const signedBytes = (groupId: string, payload: string) => new TextEncoder().encode(`relay-msg-v1\n${groupId}\n${payload}`)

// The ciphertext size would reveal roughly how long a message is. So every payload is
// padded (field "z", ignored by receivers) up to a fixed bucket: 256 B, 512 B, 1 KB, …
// The server then only learns the bucket, and a "typing" signal looks like a short text.
const MIN_BUCKET = 256

function padToBucket(content: { p: string; s: string }): Uint8Array {
  const bare = new TextEncoder().encode(JSON.stringify({ ...content, z: "" })).length
  let bucket = MIN_BUCKET
  while (bucket < bare) bucket *= 2
  return new TextEncoder().encode(JSON.stringify({ ...content, z: " ".repeat(bucket - bare) }))
}

export type Processed =
  | { type: "commit"; epoch: number }
  | { type: "message"; payload: string; from: { userId: string; deviceId: string } }

/** Applies a commit or decrypts an application message and checks who sent it. */
export async function mlsProcess(userId: string, groupId: string, text: string): Promise<Processed> {
  const message = decode(text)
  if (message.wireformat !== "mls_private_message") throw new Error("Expected an encrypted message")
  const impl = await suite()
  const state = await requireState(userId, groupId)
  const result = await processPrivateMessage(state, message.privateMessage, emptyPskIndex, impl)
  if (result.kind === "newState") {
    await save(stateName(userId, groupId), result.newState)
    return { type: "commit", epoch: Number(result.newState.groupContext.epoch) }
  }
  await save(stateName(userId, groupId), result.newState)

  const { p, s } = JSON.parse(new TextDecoder().decode(result.message)) as { p: string; s: string }
  const claimed = (JSON.parse(p) as { from?: { u?: string; d?: string } }).from
  const sender = members(state).find((m) => m.userId === claimed?.u && m.deviceId === claimed?.d)
  if (!sender || !(await impl.signature.verify(sender.signaturePublicKey, signedBytes(groupId, p), fromBase64url(s)))) {
    throw new Error("Message signature does not match a group member")
  }
  return { type: "message", payload: p, from: { userId: sender.userId, deviceId: sender.deviceId } }
}

/** Devices currently in the group (from the MLS ratchet tree). */
export async function mlsMembers(userId: string, groupId: string) {
  return members(await requireState(userId, groupId)).map(({ userId: u, deviceId, leafIndex }) => ({ userId: u, deviceId, leafIndex }))
}

/** Builds a commit that adds/removes devices. Applied only after the server accepts it. */
export async function mlsPrepareCommit(userId: string, groupId: string, addKeyPackages: string[], removeLeaves: number[]) {
  const state = await requireState(userId, groupId)
  const proposals: Proposal[] = [...addKeyPackages.length ? addProposals(addKeyPackages) : [], ...removeLeaves.map((leaf) => ({ proposalType: "remove" as const, remove: { removed: leaf } }))]
  const result = await createCommit({ state, cipherSuite: await suite() }, { extraProposals: proposals, ratchetTreeExtension: true })
  await save(pendingName(userId, groupId), result.newState)
  return {
    epoch: Number(state.groupContext.epoch),
    commit: toBase64url(encodeMlsMessage(result.commit)),
    welcome: result.welcome ? toBase64url(encodeMlsMessage({ welcome: result.welcome, wireformat: "mls_welcome", version: "mls10" })) : undefined,
  }
}

export async function mlsFinishCommit(userId: string, groupId: string, accepted: boolean) {
  const pending = await load(pendingName(userId, groupId))
  if (accepted && pending) await save(stateName(userId, groupId), pending)
  await removePrefix(pendingName(userId, groupId))
}

export async function mlsHas(userId: string, groupId: string) {
  return !!(await sealedGet<Uint8Array>(stateName(userId, groupId)))
}

export async function mlsDrop(userId: string, groupId: string) {
  await removePrefix(stateName(userId, groupId))
  await removePrefix(pendingName(userId, groupId))
}
