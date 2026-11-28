const DEFAULT_PATH = '/chats';

// After OAuth we redirect to WEB_URL + this path. Only allow paths inside our own
// site; "//evil.com" or "https://evil.com" would be an open redirect.
export function safeReturnTo(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return DEFAULT_PATH;
  if (value.startsWith('//') || value.includes('\\')) return DEFAULT_PATH;
  return value;
}
