import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// The only server the browser may talk to (HTTP + its WebSocket), besides this site.
const api = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1");
const apiOrigins = [api.origin, `${api.protocol === "https:" ? "wss:" : "ws:"}//${api.host}`];

// Content-Security-Policy: what this page may load and run. No third-party scripts,
// fonts, images or frames; network only to this site and the Relay API; workers only
// from this site (the crypto worker). Inline scripts still need 'unsafe-inline' because
// Next.js writes its page data as inline scripts in prerendered pages (a nonce would
// need fully dynamic rendering); every script FILE is pinned with SRI instead.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self' ${apiOrigins.join(" ")}${isDev ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  // Production (HTTPS): never load anything over plain HTTP.
  ...(api.protocol === "https:" ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "no-referrer" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  /* config options here */
  experimental: {
    agentFeedback: true,
    // Subresource Integrity: every script file gets an integrity hash, so a changed
    // file (e.g. on a compromised CDN) is refused by the browser.
    sri: { algorithm: "sha384" },
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Static redirect handled by the router before rendering (no page component needed).
  async redirects() {
    return [
      { source: "/", destination: "/chats", permanent: false },
      { source: "/settings", destination: "/settings/account", permanent: false },
    ]
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
