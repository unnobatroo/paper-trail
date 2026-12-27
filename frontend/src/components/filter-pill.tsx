import type { ReactNode } from "react"
import { CheckIcon, LayoutGridIcon } from "lucide-react"

import { OptionLine, PillMenu, PillTrigger } from "@/components/simple-select"
import { Select, SelectItem } from "@/components/ui/select"
import { cn } from "@/lib/utils"

type Choice = {
  value: string
  label: string
  /** For the pill, where the label is long. */
  short?: string
  icon?: ReactNode
  /** How many it has. */
  count: number
}

type Props = {
  /** What it narrows by: "Filter by type". */
  label: string
  /** What there is to pick, as in "All types" and "2 types". */
  noun: string
  choices: Choice[]
  /** None picked means all of them. */
  picked: string[]
  onPick: (picked: string[]) => void
  className?: string
}

const ALL = "all"

/** Narrows a list to one or more sorts, from inside its search. It names what is picked, so nobody thinks the rest is missing. */
export function FilterPill({ label, noun, choices, picked, onPick, className }: Props) {
  const all = `All ${noun}`
  const total = choices.reduce((n, c) => n + c.count, 0)
  const on = choices.filter((c) => picked.includes(c.value))
  if (!total && !on.length) return null

  const listed = choices.filter((c) => c.count || on.includes(c))
  const value = on.length ? on.map((c) => c.value) : [ALL]
  const change = (next: string[]) => {
    const now = next.filter((v) => v !== ALL)
    const backToAll = next.includes(ALL) && on.length > 0
    // every one of several is the same as all, but not while a search hides some
    onPick(backToAll || (now.length > 1 && now.length === choices.length) ? [] : now)
  }
  return (
    <Select multiple value={value} onValueChange={change}>
      <PillTrigger
        aria-label={`${label}: ${on.map((c) => c.label).join(", ") || all}`}
        className={cn("max-w-38", on.length > 0 && "border-(--chosen-edge) bg-(--chosen) font-semibold text-foreground shadow-(--chosen-drop) hover:bg-(--chosen) dark:bg-(--chosen)", className)}
      >
        {on.length > 1 ? `${on.length} ${noun}` : on[0]?.short ?? on[0]?.label ?? all}
      </PillTrigger>
      <PillMenu>
        {[{ value: ALL, label: all, icon: <LayoutGridIcon aria-hidden="true" />, count: total }, ...listed].map((c) => (
          <SelectItem key={c.value} value={c.value} className={cn(value.includes(c.value) && "bg-(--chosen) font-semibold text-foreground")}>
            <OptionLine label={c.label} icon={c.icon} aside={<>{c.count}<CheckIcon className={cn("ml-2.5 inline-block align-[-0.15em]", !value.includes(c.value) && "invisible")} aria-hidden="true" /></>} />
          </SelectItem>
        ))}
      </PillMenu>
    </Select>
  )
}
