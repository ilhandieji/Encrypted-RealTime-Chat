// Cookie names and lifetimes in one place.
export const ACCESS_COOKIE = 'relay_access'; // short JWT, sent to every API route
export const REFRESH_COOKIE = 'relay_refresh'; // long random token, only sent to /auth
export const SESSION_COOKIE = 'relay_session'; // no secret: tells the web proxy "signed in"
export const OAUTH_COOKIE = 'relay_oauth'; // state + PKCE verifier during an OAuth sign-in

// Cookies with this path are only sent to the auth routes, not to the rest of the API.
export const AUTH_COOKIE_PATH = '/api/v1/auth';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const OAUTH_COOKIE_TTL_MS = 10 * 60 * 1000;
// Lifetime of the socket-only token the browser uses for the WebSocket handshake.
export const SOCKET_TOKEN_TTL_SECONDS = 60;
// Two tabs may refresh with the same token at once. Within this window a reused token
// is treated as that race, not as theft.
export const REUSE_GRACE_MS = 10_000;
