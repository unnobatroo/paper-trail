import type { ReactNode } from "react"
import { CalendarIcon, FileTextIcon, ScaleIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { BudgetLine } from "@/components/evidence-bits"
import { Fact, Facts } from "@/components/facts"
import { PageLink } from "@/components/page-link"
import { Gaps } from "@/components/promise/gaps-card"
import { GlanceFacts } from "@/components/promise/glance"
import { buttonVariants } from "@/components/ui/button"
import { reviewPath } from "@/lib/address"
import { useCanReview } from "@/lib/can-review"
import { isChecked } from "@/lib/results"
import { pagesOf } from "@/lib/rows"

/** What else the record holds on a promise: when, whose job it is, the money, what is missing, where it is repeated. */
export function MoreAbout({ row, pdf }: { row: WorkspaceRow; pdf: string | undefined }) {
  const canReview = useCanReview()
  const budgets = row.trail.flatMap((t) => t.budgets)
  const gaps = [...new Set(row.trail.flatMap((t) => t.gaps))]
  return (
    <div className="grid gap-4">
      <Facts>
        <Fact icon={CalendarIcon} label="Deadline">{row.deadline_year ?? "None given"}</Fact>
        <Fact icon={FileTextIcon} label="In the strategy"><span className="flex flex-wrap gap-x-2.5">{pagesOf(row).map((page) => <PageLink key={page} url={pdf} page={page} />)}</span></Fact>
      </Facts>
      {row.trail.map((t) => <GlanceFacts key={t.commitment.id} t={t} checked={!!row.verdict && isChecked(row.verdict)} named={row.trail.length > 1} />)}
      {budgets.length > 0 && <Part title="Money in the sources">{budgets.map((b, i) => <BudgetLine key={i} b={b} />)}</Part>}
      {gaps.length > 0 && <Part title="Still missing"><Gaps gaps={gaps} /></Part>}
      {canReview && <a href={reviewPath(row)} className={buttonVariants({ variant: "secondary", className: "justify-self-start pointer-coarse:h-11 print:hidden" })}><ScaleIcon aria-hidden="true" />Open in Review</a>}
    </div>
  )
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="grid gap-1.5 border-t pt-3.5">
    <h3 className="text-sm text-muted-foreground">{title}</h3>
    {children}
  </div>
)
