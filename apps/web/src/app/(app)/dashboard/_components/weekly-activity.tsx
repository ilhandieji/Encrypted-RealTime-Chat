"use client"

import { useMemo, useState } from "react"
import { format, isToday, startOfDay, subDays } from "date-fns"
import { BarChart3Icon, TableIcon } from "lucide-react"
import { useRelayStore } from "@/stores/relay-store"
import { cn } from "@/lib/utils"

const DAYS = 7
const GRID_STEPS = [1, 0.5]

interface DayStat {
  date: Date
  sent: number
  received: number
  total: number
}

function useWeeklyStats(): DayStat[] {
  const messages = useRelayStore((s) => s.messages)
  const meId = useRelayStore((s) => s.me?.id)
  return useMemo(() => {
    const today = startOfDay(new Date())
    const days = Array.from({ length: DAYS }, (_, i) => ({ date: subDays(today, DAYS - 1 - i), sent: 0, received: 0, total: 0 }))
    const first = days[0]!.date.getTime()
    for (const list of Object.values(messages)) {
      for (const m of list) {
        if (m.system || m.status === "failed") continue
        const t = startOfDay(new Date(m.createdAt)).getTime()
        if (t < first) continue
        const day = days[Math.round((t - first) / 86_400_000)]
        if (!day) continue
        if (m.authorId === meId) day.sent += 1
        else day.received += 1
        day.total += 1
      }
    }
    return days
  }, [messages, meId])
}

/**
 * Single-series column chart (messages per day). One hue, no legend needed (the title
 * names the series); hover/focus tooltip per column; table view for exact values.
 */
export function WeeklyActivity() {
  const stats = useWeeklyStats()
  const [view, setView] = useState<"chart" | "table">("chart")
  const max = Math.max(1, ...stats.map((d) => d.total))
  const peak = stats.reduce((best, d) => (d.total > best.total ? d : best), stats[0]!)
  const total = stats.reduce((sum, d) => sum + d.total, 0)

  return (
    <section aria-labelledby="activity-title" className="rounded-2xl border bg-card p-5">
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 id="activity-title" className="font-semibold">Messages per day</h2>
          <p className="text-sm text-muted-foreground">Last 7 days · {total} messages sent and received</p>
        </div>
        <button
          type="button"
          onClick={() => setView((v) => (v === "chart" ? "table" : "chart"))}
          className="inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {view === "chart" ? <TableIcon className="size-3.5" /> : <BarChart3Icon className="size-3.5" />}
          {view === "chart" ? "Table" : "Chart"}
        </button>
      </div>

      {view === "table" ? (
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b text-left text-xs text-muted-foreground">
              <th className="py-2 font-medium">Day</th>
              <th className="py-2 text-right font-medium">Sent</th>
              <th className="py-2 text-right font-medium">Received</th>
              <th className="py-2 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {stats.map((d) => (
              <tr key={d.date.toISOString()} className="border-b last:border-0">
                <td className="py-2">{isToday(d.date) ? "Today" : format(d.date, "EEE, MMM d")}</td>
                <td className="py-2 text-right">{d.sent}</td>
                <td className="py-2 text-right">{d.received}</td>
                <td className="py-2 text-right font-medium">{d.total}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <figure>
          <figcaption className="sr-only">
            Messages per day for the last 7 days. Busiest day: {format(peak.date, "EEEE")} with {peak.total}. Use Table for exact values.
          </figcaption>
          <div className="relative flex h-48 gap-1.5 ps-7 sm:gap-3">
            {/* recessive grid + y labels */}
            {GRID_STEPS.map((step) => (
              <div key={step} aria-hidden className="pointer-events-none absolute inset-x-0 border-t border-dashed border-border" style={{ bottom: `${step * 100}%` }}>
                <span className="absolute -top-2 left-0 text-[0.6875rem] text-muted-foreground tabular-nums">{Math.round(max * step)}</span>
              </div>
            ))}
            <div aria-hidden className="absolute inset-x-0 bottom-0 border-t border-border" />
            {stats.map((d) => {
              const label = `${isToday(d.date) ? "Today" : format(d.date, "EEEE, MMM d")}: ${d.total} messages, ${d.sent} sent, ${d.received} received`
              return (
                <button
                  key={d.date.toISOString()}
                  type="button"
                  aria-label={label}
                  className="group/bar relative flex h-full flex-1 items-end justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    className="w-full max-w-11 rounded-t-[4px] bg-chart-bar transition-opacity group-hover/bar:opacity-85"
                    style={{ height: `${(d.total / max) * 100}%`, minHeight: d.total > 0 ? 3 : 0 }}
                  />
                  {d === peak && d.total > 0 && (
                    <span className="absolute text-xs font-semibold tabular-nums" style={{ bottom: `calc(${(d.total / max) * 100}% + 4px)` }}>
                      {d.total}
                    </span>
                  )}
                  <span
                    role="presentation"
                    className="pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max rounded-lg bg-popover px-2.5 py-1.5 text-left text-xs text-popover-foreground shadow-md ring-1 ring-border group-hover/bar:block group-focus-visible/bar:block"
                  >
                    <span className="block font-semibold">{isToday(d.date) ? "Today" : format(d.date, "EEE, MMM d")}</span>
                    <span className="block tabular-nums text-muted-foreground">
                      {d.total} total · {d.sent} sent · {d.received} received
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
          <div aria-hidden className="mt-2 flex gap-1.5 ps-7 sm:gap-3">
            {stats.map((d) => (
              <span key={d.date.toISOString()} className={cn("flex-1 text-center text-xs text-muted-foreground", isToday(d.date) && "font-semibold text-foreground")}>
                {isToday(d.date) ? "Today" : format(d.date, "EEE")}
              </span>
            ))}
          </div>
        </figure>
      )}
    </section>
  )
}
