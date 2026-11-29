// Browser-safe configuration only.
// Anything prefixed NEXT_PUBLIC_ is inlined into the client bundle at build time,
// so secrets (DB, Redis, private keys) must never be exposed here.
// Access must stay literal (process.env.NEXT_PUBLIC_X) for Next.js to inline it.
const apiUrl = process.env.NEXT_PUBLIC_API_URL;

if (!apiUrl) {
  throw new Error("Missing NEXT_PUBLIC_API_URL — copy apps/web/.env.example to apps/web/.env.local");
}

// Where the browser opens the Socket.IO connection. Usually the API's own origin; when
// the API is proxied through this site (Vercel without a custom domain), WebSockets
// cannot be proxied, so this points straight at the API host.
const socketUrl = process.env.NEXT_PUBLIC_SOCKET_URL ?? new URL(apiUrl).origin;

export const env = {
  apiUrl,
  socketUrl,
} as const;
