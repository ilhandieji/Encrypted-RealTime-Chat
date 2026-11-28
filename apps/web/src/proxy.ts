import { NextResponse, type NextRequest } from "next/server"

const AUTH_PAGES = ["/login", "/register"]

// Set by the API next to the httpOnly auth cookies. It holds no secret: it only lets this
// proxy send anonymous visitors to /login before any page loads. The real check is the
// API, which rejects every request without a valid access token.
const SESSION_COOKIE = "relay_session"

// Next.js 16 "proxy" (formerly middleware): runs before every page.
export function proxy(request: NextRequest) {
  const signedIn = request.cookies.has(SESSION_COOKIE)
  const { pathname, search } = request.nextUrl
  const isAuthPage = AUTH_PAGES.includes(pathname)

  if (!signedIn && !isAuthPage) {
    const url = new URL("/login", request.url)
    url.searchParams.set("callbackUrl", pathname + search)
    return NextResponse.redirect(url)
  }
  if (signedIn && isAuthPage) return NextResponse.redirect(new URL("/chats", request.url))
  return NextResponse.next()
}

// Skip Next.js internals and files with an extension (icons, images).
export const config = { matcher: ["/((?!_next/static|_next/image|.*\\.[a-z0-9]+$).*)"] }
