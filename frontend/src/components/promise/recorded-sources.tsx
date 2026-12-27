import type { TrailRow } from "@/api/client"
import { BudgetLine } from "@/components/evidence-bits"
import { Fold } from "@/components/fold"
import { SourceList } from "@/components/promise/source-list"
import { useCanReview } from "@/lib/can-review"
import { inDateOrder } from "@/lib/trail"

const FIGURES = 6

/** The sources a person confirmed, in the order they were published, and the money they mention. */
export function RecordedSources({ t }: { t: TrailRow }) {
  const shared = { desk: true, correctable: useCanReview() }
  const { counted, unrelated } = inDateOrder(t)
  return (
    <>
      {counted.length > 0 && <SourceList key={t.commitment.id} {...shared} sources={counted} contractSaid={t.contract_changed} />}
      {t.budgets.length > 0 && (
        <div className="flex flex-col gap-1 rounded-xl bg-soft p-3.5 print:border">
          <h3 className="text-sm font-bold text-info">Money in the sources</h3>
          {t.budgets.slice(0, FIGURES).map((b, i) => <BudgetLine key={i} b={b} />)}
          {t.budgets.length > FIGURES && <p className="text-sm text-muted-foreground">… and {t.budgets.length - FIGURES} more figures</p>}
        </div>
      )}
      {unrelated.length > 0 && (
        <Fold summary={`${unrelated.length} checked and found unrelated`}>
          <SourceList {...shared} sources={unrelated} folded />
        </Fold>
      )}
    </>
  )
}
