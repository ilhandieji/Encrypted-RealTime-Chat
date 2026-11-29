import { toBase64url } from "./encoding"

// A Welcome names its recipients by "KeyPackageRef" (a hash of their KeyPackage).
// We store each private KeyPackage under the same ref, base64url-encoded.
export const decodeKeyPackageRef = (ref: Uint8Array) => toBase64url(ref)
