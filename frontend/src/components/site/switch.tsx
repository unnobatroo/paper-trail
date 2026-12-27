import { useId } from "react"
import { Radio } from "@base-ui/react/radio"
import type { LucideIcon } from "lucide-react"

import { Glass } from "@/components/glass"
import { Marker } from "@/components/site/marker"
import { SimpleSelect } from "@/components/simple-select"
import { RadioGroup } from "@/components/ui/radio-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useShorter } from "@/hooks/use-shorter"
import { cn } from "@/lib/utils"

type Choice<T extends string> = {
  key: T
  label: string
  icon?: LucideIcon
  count?: number
  /** Says more about it to someone who points at it. */
  hint?: string
}

type Props<T extends string> = { label: string; choices: Choice<T>[]; value: T; onChange: (value: T) => void; /** As high as the menu bar it stands in. */ slim?: boolean }

const BAR = "rounded-full bg-card shadow-[0_0_0_1px_var(--border),0_12px_26px_-18px_#0000004d]"

/** In full, only the names, or a menu. */
const MENU = 2

/** One of a few, with the marker sliding to the one that is on. Where they don't all fit, they lose their numbers, and where even that is too long it is a menu. */
export function Switch<T extends string>({ label, choices, value, onChange, slim }: Props<T>) {
  const marker = useId()
  const { row, shorter } = useShorter(MENU, choices.length)
  const on = choices.find((c) => c.key === value)
  if (shorter === MENU) {
    // none is on where the address names none
    const count = on?.count
    const On = on?.icon
    const menu = (
      <SimpleSelect
        label={on ? `${label}: ${on.label}${count === undefined ? "" : ` ${count}`}` : label}
        value={value}
        onChange={(v) => onChange(v as T)}
        options={choices.map(({ key, label, icon: Icon, count }) => ({
          value: key, label, icon: Icon && <Icon className="size-4.25" aria-hidden="true" />, aside: count,
        }))}
        short={<>{On && <On className={cn("mr-2 inline size-4.25 align-[-0.18em]", slim && "max-[21rem]:hidden")} strokeWidth={2.2} aria-hidden="true" />}{on?.label ?? label}{count !== undefined && <b className="ml-2 text-sm font-bold">{count}</b>}</>}
        className={cn(!slim && BAR, "border-0 pr-4 pl-5 text-base font-semibold text-foreground", slim ? "data-[size=default]:h-11 narrow:pr-3 narrow:pl-3.5 max-[25rem]:[&_b]:hidden" : "data-[size=default]:h-13.5")}
      />
    )
    return slim ? <div className="relative isolate w-fit max-w-full rounded-full"><Glass radius={22} frosted />{menu}</div> : menu
  }
  return (
    <div className={cn("relative isolate max-w-full rounded-full", !slim && "shadow-[0_12px_26px_-18px_#0000004d]")}>
    <Glass radius={slim ? 22 : 27} frosted={slim} />
    <RadioGroup
      ref={row}
      aria-label={label}
      value={value}
      onValueChange={(v) => onChange(v as T)}
      className="relative flex w-auto max-w-full shrink-0 gap-0 p-1.25"
    >
      {choices.map(({ key, label, icon: Icon, count, hint }) => (
        <Tooltip key={key} disabled={!hint}>
        <TooltipTrigger delay={500} render={<Radio.Root
          value={key}
          aria-description={hint}
          className={cn("relative flex shrink-0 cursor-pointer items-center gap-2 rounded-full font-semibold text-muted-foreground outline-offset-2 focus-visible:outline-3 focus-visible:outline-ring data-checked:text-foreground narrow:px-3", slim ? "h-8.5 px-3.25 text-base pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-1.25" : "h-11 px-4.5 text-base")}
        />}>
          {value === key && <Marker of={marker} at={value} />}
          {Icon && <Icon className="size-4.25" strokeWidth={2.2} aria-hidden="true" />}
          {label}
          {count !== undefined && <> <b className={cn("text-sm font-bold tabular-nums", shorter > 0 && "sr-only")}>{count}</b></>}
        </TooltipTrigger>
        <TooltipContent>{hint}</TooltipContent>
        </Tooltip>
      ))}
    </RadioGroup>
    </div>
  )
}
