import { ScaleIcon, WalletIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { BudgetLine } from "@/components/evidence-bits"
import { Fold } from "@/components/fold"
import { PageLink } from "@/components/page-link"
import { GapsCard } from "@/components/promise/gaps-card"
import { Glance } from "@/components/promise/glance"
import { Card, CardTitle } from "@/components/ui/card"
import { buttonVariants } from "@/components/ui/button"
import { reviewPath } from "@/lib/address"
import { useCanReview } from "@/lib/can-review"
import { pagesOf } from "@/lib/rows"

/** What else the record holds on a promise: whose job it is, the money, what is missing, where it is repeated. */
export function MoreAbout({ row, pdf }: { row: WorkspaceRow; pdf: string | undefined }) {
  const canReview = useCanReview()
  const budgets = row.trail.flatMap((t) => t.budgets)
  return (
    <Fold summary="More about this promise">
      <div className="grid gap-2.5 pt-1">
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground">
          {row.deadline_year ? `Promised by ${row.deadline_year}` : "No deadline given"}
          <span className="flex flex-wrap gap-x-2">In the strategy: {pagesOf(row).map((page) => <PageLink key={page} url={pdf} page={page} />)}</span>
        </p>
        {row.trail.map((t) => <Glance key={t.commitment.id} t={t} named={row.trail.length > 1} />)}
        {budgets.length > 0 && (
          <Card>
            <CardTitle icon={WalletIcon}>Money in the sources</CardTitle>
            {budgets.map((b, i) => <BudgetLine key={i} b={b} />)}
          </Card>
        )}
        {row.trail.map((t) => <GapsCard key={t.commitment.id} gaps={t.gaps} />)}
        {canReview && <a href={reviewPath(row)} className={buttonVariants({ variant: "secondary", className: "justify-self-start" })}><ScaleIcon aria-hidden="true" />Open in Review</a>}
      </div>
    </Fold>
  )
}
