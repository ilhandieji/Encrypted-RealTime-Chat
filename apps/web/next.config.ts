import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// The only servers the browser may talk to (HTTP + the WebSocket), besides this site.
const api = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1");
const socket = new URL(process.env.NEXT_PUBLIC_SOCKET_URL ?? api.origin);
const wsOrigin = (url: URL) => `${url.protocol === "https:" ? "wss:" : "ws:"}//${url.host}`;
const apiOrigins = [...new Set([api.origin, wsOrigin(api), socket.origin, wsOrigin(socket)])];

// Without a custom domain (web on *.vercel.app, API elsewhere) the auth cookies would be
// third-party. Then the browser calls /api/v1 on THIS site and Vercel forwards it to the
// API (server-side env, never NEXT_PUBLIC_), so the cookies belong to this site.
const apiProxyOrigin = process.env.RELAY_API_ORIGIN;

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
  async rewrites() {
    return apiProxyOrigin ? [{ source: "/api/v1/:path*", destination: `${apiProxyOrigin}/api/v1/:path*` }] : [];
  },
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
