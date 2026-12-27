import type { ComponentProps } from "react"

import type { Schemas } from "@/api/client"
import { LandmarkIcon, TriangleAlertIcon } from "lucide-react"

import { Explained } from "@/components/tips"
import { BUDGET_LABEL, FLAG_HELP, FLAG_LABEL, OWN_REPORT, POLARITY_LABEL, money } from "@/lib/labels"
import { CONTRACT_CHANGED } from "@/lib/results"
import { cn } from "@/lib/utils"

/** What to be careful about in a source: a cancellation, a flag. A line each. */
export function EvidenceWarnings({ ev, without }: { ev: Schemas["EvidenceItem"]; /** The flag that is said elsewhere. */ without?: string }) {
  const polarity = POLARITY_LABEL[ev.polarity]
  const flags = ev.flags.filter((flag) => flag !== without)
  if (!polarity && !flags.length) return null
  return (
    <div className="grid justify-items-start gap-0.5 text-sm">
      {polarity && <Caution className="text-sm">{polarity}</Caution>}
      {flags.map((flag) => (
        <Explained key={flag} about={FLAG_LABEL[flag]} info={FLAG_HELP[flag]} className="text-left underline decoration-current/30 decoration-dotted underline-offset-4 hover:decoration-current">
          <Caution className="text-sm" render="span">{FLAG_LABEL[flag]}</Caution>
        </Explained>
      ))}
    </div>
  )
}

/** The projects and procurements a source is about, unless its title names them. */
export function ProjectCodes({ ev }: { ev: Schemas["EvidenceItem"] }) {
  const codes = ev.procurement_ids.filter((id) => !ev.title?.includes(id))
  // EU projects are named after their programme (KEHOP-1.2.1…), procurements by a number
  return codes.length > 0 && <p className="text-sm text-muted-foreground wrap-anywhere">{/^\p{Lu}+[-_]/u.test(codes[0]) ? "Project" : "Procurement"} {codes.join(", ")}</p>
}

/** On every source that is the council's word about itself. */
export function OwnReport() {
  return (
    <Explained about={OWN_REPORT} info="The council about its own work." className="inline-flex w-fit items-center gap-1.5 text-start text-sm">
      <LandmarkIcon className="size-4 shrink-0 text-info" aria-hidden="true" />{OWN_REPORT}
    </Explained>
  )
}

/** Something to look out for: a warning sign in amber, and plain words. */
export function Caution({ className, children, render: Tag = "p", ...props }: ComponentProps<"p"> & { render?: "p" | "span" }) {
  return (
    <Tag className={cn("flex w-fit items-start gap-1.5 text-base leading-snug text-foreground", className)} {...props}>
      <TriangleAlertIcon className="mt-[0.15em] size-[1.15em] shrink-0 text-warning" strokeWidth={2.2} aria-hidden="true" />
      {children}
    </Tag>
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
