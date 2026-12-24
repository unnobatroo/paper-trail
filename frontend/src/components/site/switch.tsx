import { useId, useLayoutEffect, useRef } from "react"
import { Radio } from "@base-ui/react/radio"
import { motion } from "motion/react"
import type { LucideIcon } from "lucide-react"

import { RadioGroup } from "@/components/ui/radio-group"

type Choice<T extends string> = {
  key: T
  label: string
  icon?: LucideIcon
  count?: number
  /** Says more about it to someone who points at it. */
  hint?: string
}

type Props<T extends string> = { label: string; choices: Choice<T>[]; value: T; onChange: (value: T) => void }

/** One of a few, with the marker sliding to the one that is on. */
export function Switch<T extends string>({ label, choices, value, onChange }: Props<T>) {
  const marker = useId()
  const group = useRef<HTMLDivElement>(null)
  // where they don't all fit, the one that is on is in sight: put there here, and kept there by its
  // snap point when the strip or a count changes. not scrollIntoView: it would move the page too
  useLayoutEffect(() => {
    const on = group.current?.querySelector<HTMLElement>("[data-checked]")
    if (on) group.current!.scrollLeft = on.offsetLeft + on.offsetWidth / 2 - group.current!.clientWidth / 2
  }, [value])
  return (
    <RadioGroup
      ref={group}
      aria-label={label}
      value={value}
      onValueChange={(v) => onChange(v as T)}
      className="relative flex w-auto max-w-full shrink-0 gap-0 snap-x snap-proximity overflow-x-auto rounded-full bg-card p-1.25 shadow-[0_0_0_1px_var(--border),0_12px_26px_-18px_#0000004d] scrollbar-none"
    >
      {choices.map(({ key, label, icon: Icon, count, hint }) => (
        <Radio.Root
          key={key}
          value={key}
          title={hint}
          className="relative isolate flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full px-4.5 text-base font-[600] text-muted-foreground outline-offset-2 focus-visible:outline-3 focus-visible:outline-ring data-checked:snap-center data-checked:text-ink narrow:px-3"
        >
          {value === key && <motion.i layoutId={marker} transition={{ type: "spring", stiffness: 520, damping: 40 }} className="absolute inset-0 -z-1 rounded-full bg-mark keep-color" />}
          {Icon && <Icon className="size-4.25" strokeWidth={2.2} aria-hidden="true" />}
          {label}
          {count !== undefined && <> <b className="text-sm font-[680] tabular-nums">{count}</b></>}
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
