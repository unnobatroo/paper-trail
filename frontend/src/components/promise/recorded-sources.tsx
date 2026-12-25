import type { TrailRow } from "@/api/client"
import { BudgetLine, EvidenceWarnings } from "@/components/evidence-bits"
import { Fold } from "@/components/fold"
import { SourceLink } from "@/components/source-link"
import { SourceText } from "@/components/bilingual"
import { SourceCard } from "@/components/promise/source-card"
import { CorrectSource } from "@/components/review/correct-source"
import { Quote } from "@/components/quote"
import { useCanReview } from "@/lib/can-review"
import { day } from "@/lib/labels"
import { inDateOrder, type Recorded } from "@/lib/trail"

/** One confirmed source: what it shows, when it was published, and its own words. */
function Source({ source: { ev, confirmedAt, linkId, relationship } }: { source: Recorded }) {
  const canReview = useCanReview()
  const quote = ev.snippet || ev.status_excerpt
  const about = [ev.publisher, confirmedAt && `confirmed ${day(confirmedAt)}`].filter(Boolean).join(" · ")
  return (
    <SourceCard ev={ev} relationship={relationship}>
      {ev.title && <h3 className="text-[1rem] leading-snug font-[620]"><SourceText>{ev.title}</SourceText></h3>}
      {quote && <Quote className="text-[1.0625rem]">{quote}</Quote>}
      <EvidenceWarnings ev={ev} />
      <SourceLink url={ev.url} title={ev.title} />
      {about && <p className="text-sm text-foreground/75">{about}</p>}
      {canReview && relationship && <CorrectSource key={relationship} linkId={linkId} title={ev.title || ev.url} relationship={relationship} />}
    </SourceCard>
  )
}

const FIGURES = 6

/** The sources a person confirmed, in the order they were published, and the money they mention. */
export function RecordedSources({ t }: { t: TrailRow }) {
  const { counted, unrelated } = inDateOrder(t)
  return (
    <>
      {counted.map((s) => <Source key={s.ev.id} source={s} />)}
      {t.budgets.length > 0 && (
        <div className="flex flex-col gap-1 rounded-xl bg-soft p-3.5 print:border">
          <h3 className="text-sm font-[640] text-info">Money in the sources</h3>
          {t.budgets.slice(0, FIGURES).map((b, i) => <BudgetLine key={i} b={b} />)}
          {t.budgets.length > FIGURES && <p className="text-sm text-muted-foreground">… and {t.budgets.length - FIGURES} more figures</p>}
        </div>
      )}
      {unrelated.length > 0 && (
        <Fold summary={`${unrelated.length} checked and found unrelated`}>
          {unrelated.map((s) => <Source key={s.ev.id} source={s} />)}
        </Fold>
      )}
    </>
  )
}
