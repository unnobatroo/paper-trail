import type { ReactNode } from "react"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

export type Option = { value: string; label: string }

/** A dropdown over a list of options, named by a visible label (`id`) or, without one, by `label`. */
export function SimpleSelect({
  value,
  onChange,
  options,
  label,
  id,
  className,
  disabled,
  icon,
  short,
}: {
  value: string
  onChange: (value: string) => void
  options: Option[]
  /** The accessible name when no visible label points at `id`. */
  label: string
  /** Set when a `<label htmlFor>` names it: the visible label is then its name. */
  id?: string
  className?: string
  disabled?: boolean
  /** Shown instead of the picked option, for a small square button. */
  icon?: ReactNode
  /** Shown instead of the picked option, as quiet text on a bar. */
  short?: string
}) {
  const items = Object.fromEntries(options.map((o) => [o.value, o.label]))
  return (
    <Select value={value} onValueChange={(v) => v !== null && onChange(String(v))} items={items} disabled={disabled}>
      <SelectTrigger id={id} aria-label={id ? undefined : label} className={cn("max-w-full", icon && "size-8 justify-center p-0 pointer-coarse:size-11 [&>svg:last-child]:hidden", short && "shrink-0 border-transparent bg-transparent text-muted-foreground tabular-nums hover:bg-soft hover:text-foreground pointer-coarse:h-10.5 dark:bg-transparent", className)}>
        {icon ?? short ?? <SelectValue />}
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} {...((icon || short) && { align: "end", className: "w-auto max-w-[min(30rem,calc(100vw-2rem))]" })}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
