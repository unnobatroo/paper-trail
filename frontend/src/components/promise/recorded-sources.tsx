import { useLayoutEffect, useRef, useState } from "react"
import { ChevronRightIcon } from "lucide-react"

import type { TrailRow } from "@/api/client"
import { BudgetLine, EvidenceWarnings, ProjectCodes } from "@/components/evidence-bits"
import { Fold } from "@/components/fold"
import { SourceLink } from "@/components/source-link"
import { SourceText } from "@/components/bilingual"
import { FoldedSource, SourceEntry } from "@/components/promise/source-entry"
import { CorrectSource } from "@/components/review/correct-source"
import { Quote } from "@/components/quote"
import { useCanReview } from "@/lib/can-review"
import { longDay, saysMore } from "@/lib/labels"
import { inDateOrder, titleOf, type Recorded } from "@/lib/trail"
import { cn } from "@/lib/utils"

type SourceProps = {
  source: Recorded
  /** One line only; pressing it opens it. */
  folded: boolean
  onOpen: () => void
}

/** One confirmed source: what it shows, when it was published, and its own words. Pressed once it is open, it can be corrected. */
function Source({ source: { ev, confirmedAt, linkId, relationship }, folded, onOpen }: SourceProps) {
  const canReview = useCanReview()
  const canCorrect = canReview && !!relationship
  const [correcting, setCorrecting] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const title = titleOf(ev)
  const quote = ev.snippet || ev.status_excerpt
  if (folded) return <FoldedSource ev={ev} relationship={relationship} title={title} onOpen={onOpen} />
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
      <h3 className="text-lg font-semibold">
        {canCorrect
          ? <button ref={button} type="button" aria-label={`Correct: ${title}`} aria-haspopup="dialog" aria-expanded={correcting} onClick={() => setCorrecting(true)} className="flex gap-1.5 text-left outline-none"><SourceText>{title}</SourceText><ChevronRightIcon className="mt-0.5 hidden size-4.5 shrink-0 opacity-60 pointer-coarse:block" aria-hidden="true" /></button>
          : <SourceText>{title}</SourceText>}
      </h3>
      <EvidenceWarnings ev={ev} />
      {quote && saysMore(quote, ev.title) && <Quote className="text-lg leading-[1.55]">{quote}</Quote>}
      <ProjectCodes ev={ev} />
      {canCorrect && <CorrectSource key={relationship} linkId={linkId} relationship={relationship} open={correcting} onOpenChange={setCorrecting} button={button} />}
    </SourceEntry>
  )
}

/** As many as can be read one under the other. */
const FEW = 3

/** Sources one under the other. Where there are many, one is open at a time: at first the one that shows the most. */
function Sources({ sources }: { sources: Recorded[] }) {
  const [opened, setOpened] = useState<number>()
  const list = useRef<HTMLUListElement>(null)
  const first = sources.find((s) => s.relationship === "direct_implementation") ?? sources[0]
  const open = sources.find((s) => s.linkId === opened) ?? first
  // the row that was pressed is gone, and what it opened has the focus
  useLayoutEffect(() => {
    if (opened === undefined) return
    const now = list.current?.querySelector<HTMLElement>("[data-open]")
    now?.focus({ preventScroll: true })
    now?.scrollIntoView({ block: "start" })
  }, [opened])
  const many = sources.length > FEW
  return (
    <ul ref={list} className={cn("grid", many ? "gap-1" : "divide-y")}>
      {sources.map((s) => {
        const folded = many && s !== open
        return (
          <li key={s.linkId} data-open={many && !folded ? "" : undefined} tabIndex={many && !folded ? -1 : undefined} className="min-w-0 scroll-my-4 outline-none">
            <Source source={s} folded={folded} onOpen={() => setOpened(s.linkId)} />
          </li>
        )
      })}
    </ul>
  )
}

const FIGURES = 6

/** The sources a person confirmed, in the order they were published, and the money they mention. */
export function RecordedSources({ t }: { t: TrailRow }) {
  const { counted, unrelated } = inDateOrder(t)
  return (
    <>
      {counted.length > 0 && <Sources key={t.commitment.id} sources={counted} />}
      {t.budgets.length > 0 && (
        <div className="flex flex-col gap-1 rounded-xl bg-soft p-3.5 print:border">
          <h3 className="text-sm font-bold text-info">Money in the sources</h3>
          {t.budgets.slice(0, FIGURES).map((b, i) => <BudgetLine key={i} b={b} />)}
          {t.budgets.length > FIGURES && <p className="text-sm text-muted-foreground">… and {t.budgets.length - FIGURES} more figures</p>}
        </div>
      )}
      {unrelated.length > 0 && (
        <Fold summary={`${unrelated.length} checked and found unrelated`}>
          <Sources sources={unrelated} />
        </Fold>
      )}
    </>
  )
}
