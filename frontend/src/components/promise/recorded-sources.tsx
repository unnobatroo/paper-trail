import type { TrailRow } from "@/api/client"
import { Fold } from "@/components/fold"
import { SourceList } from "@/components/promise/source-list"
import { useCanReview } from "@/lib/can-review"
import { inDateOrder } from "@/lib/trail"

/** The sources a person confirmed, in the order they were published. */
export function RecordedSources({ t }: { t: TrailRow }) {
  const shared = { desk: true, correctable: useCanReview() }
  const { counted, unrelated } = inDateOrder(t)
  return (
    <>
      {counted.length > 0 && <SourceList key={t.commitment.id} {...shared} sources={counted} contractSaid={t.contract_changed} />}
      {unrelated.length > 0 && (
        <Fold summary={`${unrelated.length} checked and found unrelated`}>
          <SourceList {...shared} sources={unrelated} folded />
        </Fold>
      )}
    </>
  )
}
