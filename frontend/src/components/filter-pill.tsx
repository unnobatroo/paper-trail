import type { ReactNode } from "react"
import { LayoutGridIcon } from "lucide-react"

import { SimpleSelect } from "@/components/simple-select"
import { cn } from "@/lib/utils"

type Props = {
  /** What it narrows by: "Filter by type". */
  label: string
  /** What it says while nothing is picked: "All types". */
  all: string
  /** Everything that can be picked, with how many each has. `short` is for the pill, where the label is long. */
  choices: { value: string; label: string; short?: string; icon?: ReactNode; count: number }[]
  value: string | null
  onChange: (value: string | null) => void
}

const ALL = "all"

/** Narrows a list, from inside its search. It names what is picked, so nobody thinks the rest is missing. */
export function FilterPill({ label, all, choices, value, onChange }: Props) {
  const total = choices.reduce((n, c) => n + c.count, 0)
  const picked = choices.find((c) => c.value === value)
  if (!total && !picked) return null

  const name = picked?.label ?? all
  return (
    <SimpleSelect
      label={`${label}: ${name}`}
      value={picked?.value ?? ALL}
      onChange={(to) => onChange(to === ALL ? null : to)}
      short={picked?.short ?? name}
      className={cn("max-w-38", picked ? "border-(--chosen-edge) bg-(--chosen) font-[600] text-foreground shadow-(--chosen-drop) hover:bg-(--chosen) dark:bg-(--chosen)" : "border-border")}
      options={[{ value: ALL, label: all, icon: <LayoutGridIcon aria-hidden="true" />, count: total }, ...choices.filter((c) => c.count || c === picked)].map(({ value, label, icon, count }) => ({ value, label, icon, aside: count }))}
    />
  )
}
