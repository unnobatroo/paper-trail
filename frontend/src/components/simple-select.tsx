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
}) {
  const items = Object.fromEntries(options.map((o) => [o.value, o.label]))
  return (
    <Select value={value} onValueChange={(v) => v !== null && onChange(String(v))} items={items} disabled={disabled}>
      <SelectTrigger id={id} aria-label={id ? undefined : label} className={cn("max-w-full", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
