import {
  differenceInMinutes,
  format,
  isThisWeek,
  isThisYear,
  isToday,
  isYesterday,
} from "date-fns"

/** Chat list: 10:42 · Yesterday · Mon · 11/24/26 */
export function formatListTime(iso: string) {
  const date = new Date(iso)
  if (isToday(date)) return format(date, "HH:mm")
  if (isYesterday(date)) return "Yesterday"
  if (isThisWeek(date, { weekStartsOn: 1 })) return format(date, "EEE")
  return format(date, isThisYear(date) ? "MMM d" : "MM/dd/yy")
}

/** Inside a bubble. */
export function formatMessageTime(iso: string) {
  return format(new Date(iso), "HH:mm")
}

/** Day separators in the conversation. */
export function formatDayLabel(iso: string) {
  const date = new Date(iso)
  if (isToday(date)) return "Today"
  if (isYesterday(date)) return "Yesterday"
  if (isThisWeek(date, { weekStartsOn: 1 })) return format(date, "EEEE")
  return format(date, isThisYear(date) ? "EEEE, MMMM d" : "MMMM d, yyyy")
}

export function formatLastSeen(iso: string | null, now = Date.now()) {
  if (!iso) return "last seen recently"
  const date = new Date(iso)
  const minutes = differenceInMinutes(now, date)
  if (minutes < 1) return "last seen just now"
  if (minutes < 60) return `last seen ${minutes} min ago`
  if (isToday(date)) return `last seen today at ${format(date, "HH:mm")}`
  if (isYesterday(date)) return `last seen yesterday at ${format(date, "HH:mm")}`
  return `last seen ${format(date, isThisYear(date) ? "MMM d" : "MMM d, yyyy")}`
}

export function formatJoined(iso: string) {
  return format(new Date(iso), "MMMM yyyy")
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? "?"
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : ""
  return (first + last).toUpperCase()
}

export function isSameDay(a: string, b: string) {
  return new Date(a).toDateString() === new Date(b).toDateString()
}
