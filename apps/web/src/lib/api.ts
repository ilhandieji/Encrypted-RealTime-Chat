import { env } from "@/lib/env"

/** An HTTP error from the API, with its status and the API's message. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    /** The full JSON error body (some errors carry extra fields). */
    public readonly data: unknown = null,
  ) {
    super(message)
  }
}

// Calls where a 401 means "wrong input", not "access token expired".
const NO_REFRESH = ["/auth/refresh", "/auth/login", "/auth/register", "/auth/logout"]

// Several requests may get 401 at the same moment; they share one refresh call.
let refreshing: Promise<boolean> | null = null
export function refreshSession() {
  refreshing ??= fetch(`${env.apiUrl}/auth/refresh`, { method: "POST", credentials: "include" })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

/**
 * fetch() for the Relay API. The auth cookies are httpOnly, so this code never sees a token:
 * `credentials: "include"` lets the browser attach them. When the 15-minute access token has
 * expired (401), it refreshes the session once and repeats the request.
 */
export async function apiFetch<T>(path: string, init: RequestInit & { json?: unknown } = {}, canRefresh = true): Promise<T> {
  const { json, headers, ...rest } = init
  const response = await fetch(`${env.apiUrl}${path}`, {
    ...rest,
    credentials: "include",
    headers: json === undefined ? headers : { "content-type": "application/json", ...headers },
    body: json === undefined ? rest.body : JSON.stringify(json),
  })

  if (response.status === 401 && canRefresh && !NO_REFRESH.includes(path) && (await refreshSession())) {
    return apiFetch<T>(path, init, false)
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as { message?: string | string[] } | null
    const message = Array.isArray(data?.message) ? data.message[0] : data?.message
    throw new ApiError(response.status, message ?? "Something went wrong. Please try again.", data)
  }
  return (response.status === 204 ? undefined : await response.json()) as T
}
