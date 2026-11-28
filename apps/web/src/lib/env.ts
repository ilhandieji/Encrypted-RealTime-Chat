// Browser-safe configuration only.
// Anything prefixed NEXT_PUBLIC_ is inlined into the client bundle at build time,
// so secrets (DB, Redis, private keys) must never be exposed here.
// Access must stay literal (process.env.NEXT_PUBLIC_X) for Next.js to inline it.
const apiUrl = process.env.NEXT_PUBLIC_API_URL;

if (!apiUrl) {
  throw new Error("Missing NEXT_PUBLIC_API_URL — copy apps/web/.env.example to apps/web/.env.local");
}

export const env = {
  apiUrl,
} as const;
