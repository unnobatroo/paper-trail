import { useRef, useState } from "react"
import { ChevronRightIcon } from "lucide-react"

import type { TrailRow } from "@/api/client"
import { BudgetLine, EvidenceWarnings } from "@/components/evidence-bits"
import { Fold } from "@/components/fold"
import { SourceLink } from "@/components/source-link"
import { SourceText } from "@/components/bilingual"
import { SourceEntry } from "@/components/promise/source-entry"
import { CorrectSource } from "@/components/review/correct-source"
import { Quote } from "@/components/quote"
import { useCanReview } from "@/lib/can-review"
import { longDay } from "@/lib/labels"
import { inDateOrder, siteOf, type Recorded } from "@/lib/trail"

/** One confirmed source: what it shows, when it was published, and its own words. */
function Source({ source: { ev, confirmedAt, linkId, relationship } }: { source: Recorded }) {
  const canReview = useCanReview()
  const canCorrect = canReview && !!relationship
  const [correcting, setCorrecting] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const title = ev.title || siteOf(ev.url)
  const quote = ev.snippet || ev.status_excerpt
  return (
    <SourceEntry
      ev={ev}
      relationship={relationship}
      onPress={canCorrect ? () => setCorrecting(true) : undefined}
      from={
        <>
          <SourceLink url={ev.url} title={ev.title} />
          {confirmedAt && !ev.published_on && <span>Confirmed {longDay(confirmedAt)}</span>}
        </>
      }
    >
      {(ev.title || canCorrect) && (
        <h3 className="text-[1rem] leading-snug font-[620]">
          {canCorrect
            ? <button ref={button} type="button" aria-label={`Correct: ${title}`} aria-haspopup="dialog" onClick={() => setCorrecting(true)} className="flex gap-1.5 text-left outline-none"><SourceText>{title}</SourceText><ChevronRightIcon className="mt-0.5 hidden size-4.5 shrink-0 opacity-60 pointer-coarse:block" aria-hidden="true" /></button>
            : <SourceText>{title}</SourceText>}
        </h3>
      )}
      {quote && <Quote brief from={ev.status_excerpt} className="text-[1.0625rem]">{quote}</Quote>}
      <EvidenceWarnings ev={ev} />
      {canCorrect && <CorrectSource key={relationship} linkId={linkId} title={title} relationship={relationship} open={correcting} onOpenChange={setCorrecting} button={button} />}
    </SourceEntry>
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
