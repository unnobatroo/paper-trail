import type { ReactNode } from "react"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"

export type Option = {
  value: string
  label: string
  icon?: ReactNode
  /** A second, quieter line, for options that need more than a name. */
  about?: string
  /** What stands quietly at the end of its line. */
  aside?: ReactNode
}

/** A dropdown over a list of options, named by a visible label (`id`) or, without one, by `label`. */
export function SimpleSelect({
  value,
  onChange,
  options,
  label,
  id,
  className,
  disabled,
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
  /** Shown instead of the picked option, as quiet text on a bar. */
  short?: string
}) {
  const items = Object.fromEntries(options.map((o) => [o.value, o.label]))
  return (
    <Select value={value} onValueChange={(v) => v !== null && onChange(String(v))} items={items} disabled={disabled}>
      <SelectTrigger id={id} aria-label={id ? undefined : label} className={cn("max-w-full", short && "shrink-0 border-border bg-transparent text-muted-foreground tabular-nums hover:bg-(--chosen) hover:text-foreground data-popup-open:bg-(--chosen) data-popup-open:text-foreground pointer-coarse:h-10.5 dark:bg-transparent", className)}>
        {short ? <span className="truncate">{short}</span> : <SelectValue />}
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} {...(short && { align: "end", sideOffset: 12, className: "max-w-[min(26rem,calc(100vw-2rem))]" })}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className={cn(o.about && "py-2.5", o.value === value && "chosen font-[620] focus:bg-(--chosen)")}>
            {o.icon || o.about || o.aside ? (
              <span className="flex min-w-0 flex-1 items-baseline gap-2.5 whitespace-normal">
                {o.icon && <span className="self-center text-muted-foreground">{o.icon}</span>}
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className={cn(o.about && "text-base leading-snug font-[600] tracking-[-0.01em]")}>{o.label}</span>
                  {o.about && <span className="text-sm opacity-75">{o.about}</span>}
                </span>
                {o.aside && <span className="pl-2.5 text-sm tabular-nums opacity-75">{o.aside}</span>}
              </span>
            ) : o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
