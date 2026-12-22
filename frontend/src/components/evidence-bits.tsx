import type { Schemas } from "@/api/client"
import { Chip } from "@/components/chip"
import { Explained } from "@/components/tips"
import { BUDGET_LABEL, FLAG_HELP, FLAG_LABEL, POLARITY_LABEL, money } from "@/lib/labels"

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
