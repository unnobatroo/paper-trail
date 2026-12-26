import type { ComponentProps } from "react"

import type { Schemas } from "@/api/client"
import { LandmarkIcon, TriangleAlertIcon } from "lucide-react"

import { Chip } from "@/components/chip"
import { Explained } from "@/components/tips"
import { BUDGET_LABEL, FLAG_HELP, FLAG_LABEL, OWN_REPORT, POLARITY_LABEL, money } from "@/lib/labels"
import { CONTRACT_CHANGED } from "@/lib/results"
import { cn } from "@/lib/utils"

/** What to be careful about in a source: a cancellation, a flag; and its procurement numbers. */
export function EvidenceWarnings({ ev }: { ev: Schemas["EvidenceItem"] }) {
  const polarity = POLARITY_LABEL[ev.polarity]
  if (!polarity && !ev.flags.length && !ev.procurement_ids.length) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {polarity && <Chip tone="red">{polarity}</Chip>}
      {ev.flags.map((flag) => (
        <Explained key={flag} about={FLAG_LABEL[flag]} info={FLAG_HELP[flag]}>
          <Chip tone={flag === "regression_warning" ? "red" : "amber"}>{FLAG_LABEL[flag]}</Chip>
        </Explained>
      ))}
      {ev.procurement_ids.map((id) => (
        <Chip key={id}>{id}</Chip>
      ))}
    </div>
  )
}

/** On every source that is the council's word about itself, above a link that covers the whole. */
export function OwnReport() {
  return (
    <Explained about={OWN_REPORT} info="The council wrote this about its own work." className="relative z-1 inline-flex w-fit items-center gap-1.5 text-start text-sm">
      <LandmarkIcon className="size-4 shrink-0 text-info" aria-hidden="true" />{OWN_REPORT}
    </Explained>
  )
}

/** Something to look out for, on amber with a warning sign. */
export function Caution({ className, children, ...props }: ComponentProps<"p">) {
  return (
    <p className={cn("flex w-fit gap-1.5 rounded-md bg-(--amber-4) px-2 py-1 text-[0.9375rem] leading-snug font-[570] text-(--amber-12)", className)} {...props}>
      <TriangleAlertIcon className="mt-[0.15em] size-[1.1em] shrink-0" aria-hidden="true" />
      {children}
    </p>
  )
}

/** Beside a result that a changed contract puts in doubt. */
export function ContractNote({ className }: { className?: string }) {
  return (
    <Caution className={className}>{CONTRACT_CHANGED}</Caution>
  )
}

/** One budget figure as "kind · amount · year". */
export function BudgetLine({ b }: { b: Schemas["BudgetRecord"] }) {
  // as written in the source when it couldn't be read exactly
  const amount = b.amount_native ? money(b.amount_native, b.currency) : b.amount_raw
  return (
    <p className="tabular-nums first-letter:uppercase">
      {[BUDGET_LABEL[b.kind], amount, b.fiscal_year ? String(b.fiscal_year) : ""].filter(Boolean).join(" · ")}
    </p>
  )
}
