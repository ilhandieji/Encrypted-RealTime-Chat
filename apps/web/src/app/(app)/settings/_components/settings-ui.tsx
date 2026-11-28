"use client"

import { cn } from "@/lib/utils"

export function SettingsSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/\W+/g, "-")}`
  return (
    <section aria-labelledby={id} className="rounded-2xl border bg-card">
      <header className="px-5 pt-5 pb-1 sm:px-6">
        <h2 id={id} className="font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
      </header>
      <div className="divide-y px-5 sm:px-6">{children}</div>
    </section>
  )
}

/** One row: label + description on the left, control on the right. */
export function SettingRow({ label, description, htmlFor, children }: { label: string; description?: React.ReactNode; htmlFor?: string; children: React.ReactNode }) {
  const Label = htmlFor ? "label" : "div"
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
      <Label {...(htmlFor ? { htmlFor } : {})} className="min-w-0 flex-1 basis-64">
        <span className="block text-sm font-medium">{label}</span>
        {description && <span className="mt-0.5 block text-sm text-muted-foreground">{description}</span>}
      </Label>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

/** Accessible radio group rendered as pills or cards. */
export function ChoiceGroup<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: Array<{ value: T; label: string; description?: string; preview?: React.ReactNode }>
  className?: string
}) {
  const name = label.toLowerCase().replace(/\W+/g, "-")
  return (
    <fieldset className={cn("flex flex-wrap gap-2", className)}>
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <label key={option.value} className="cursor-pointer">
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="peer sr-only"
          />
          <span
            className={cn(
              "flex flex-col gap-2 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors peer-checked:border-primary peer-checked:bg-primary-soft peer-checked:text-primary-strong peer-focus-visible:ring-2 peer-focus-visible:ring-ring hover:bg-accent",
              option.preview && "p-2 pb-2.5",
            )}
          >
            {option.preview}
            <span className={cn(option.preview && "px-1")}>{option.label}</span>
            {option.description && <span className="text-xs font-normal text-muted-foreground">{option.description}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  )
}
