import type { TrailRow } from "@/api/client"
import { BudgetLine, EvidenceWarnings } from "@/components/evidence-bits"
import { Fold } from "@/components/fold"
import { SourceLink } from "@/components/source-link"
import { TONE_TEXT } from "@/components/chip"
import { SourceText } from "@/components/bilingual"
import { SourceTray } from "@/components/promise/source-tray"
import { CorrectSource } from "@/components/review/correct-source"
import { Quote } from "@/components/quote"
import { useCanReview } from "@/lib/can-review"
import { BUCKET_TONE, day } from "@/lib/labels"
import { inDateOrder, type Recorded } from "@/lib/trail"
import { cn } from "@/lib/utils"

/** One confirmed source: what it shows, when it was published, and its own words. */
function Source({ source: { ev, bucket, confirmedAt, linkId, relationship } }: { source: Recorded }) {
  const canReview = useCanReview()
  const quote = ev.snippet || ev.status_excerpt
  const about = [ev.publisher, confirmedAt && `confirmed ${day(confirmedAt)}`].filter(Boolean).join(" · ")
  return (
    <article className="flex flex-col items-start gap-1.5 rounded-xl bg-card px-4.5 py-4 shadow-card print:border">
      <p className="flex w-full flex-wrap justify-between gap-x-3 text-sm text-muted-foreground">
        <span className={cn("font-[640]", TONE_TEXT[BUCKET_TONE[bucket]])}>{bucket}</span>
        {ev.published_on && <time dateTime={ev.published_on}>{day(ev.published_on)}</time>}
      </p>
      {ev.title && <h3 className="text-[1rem] leading-snug font-[620]"><SourceText>{ev.title}</SourceText></h3>}
      {quote && <Quote className="text-[1.0625rem]">{quote}</Quote>}
      <EvidenceWarnings ev={ev} />
      <SourceLink url={ev.url} title={ev.title} />
      {about && <p className="text-sm text-muted-foreground">{about}</p>}
      {canReview && relationship && <CorrectSource key={relationship} linkId={linkId} title={ev.title || ev.url} relationship={relationship} />}
    </article>
  )
}

const FIGURES = 6

/** The sources a person confirmed, in the order they were published, and the money they mention. */
export function RecordedSources({ t }: { t: TrailRow }) {
  const { counted, unrelated } = inDateOrder(t)
  return (
    <>
      {counted.length > 0 && <SourceTray>{counted.map((s) => <Source key={s.ev.id} source={s} />)}</SourceTray>}
      {t.budgets.length > 0 && (
        <div className="flex flex-col gap-1 rounded-xl bg-soft p-3.5 print:border">
          <h3 className="text-sm font-[640] text-info">Money in the sources</h3>
          {t.budgets.slice(0, FIGURES).map((b, i) => <BudgetLine key={i} b={b} />)}
          {t.budgets.length > FIGURES && <p className="text-sm text-muted-foreground">… and {t.budgets.length - FIGURES} more figures</p>}
        </div>
      )}
      {unrelated.length > 0 && (
        <Fold summary={`${unrelated.length} checked and found unrelated`}>
          <SourceTray>{unrelated.map((s) => <Source key={s.ev.id} source={s} />)}</SourceTray>
        </Fold>
      )}
    </>
  )
}
