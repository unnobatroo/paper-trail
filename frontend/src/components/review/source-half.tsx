import { LightbulbIcon } from "lucide-react"

import type { LinkView, WorkspaceRow } from "@/api/client"
import { ModelNote, SourceText } from "@/components/bilingual"
import { BudgetLine, EvidenceWarnings, OwnReport } from "@/components/evidence-bits"
import { Quote } from "@/components/quote"
import { Half, HalfName, HalfTitle } from "@/components/review/half"
import { SimpleSelect } from "@/components/simple-select"
import { Skeleton } from "@/components/ui/skeleton"
import { STATUS_SENTENCE, evidenceKind, longDay } from "@/lib/labels"
import { bestFirst } from "@/lib/rows"
import { siteOf } from "@/lib/trail"

type Props = {
  row: WorkspaceRow
  /** The match, with its details once they are loaded. */
  view: LinkView
  /** The quote is still on its way. */
  waiting: boolean
  onOpenMatch: (linkId: number) => void
}

/** The source on the desk: what an official site says that may be about the promise, and why it was matched. */
export function SourceHalf({ row, view, waiting, onOpenMatch }: Props) {
  const { link, evidence: ev, budgets, note } = view
  const quote = ev?.status_excerpt || ev?.snippet
  const about = ev && [ev.publisher, evidenceKind(ev.url, ev.title)].filter(Boolean).join(" · ")
  const matches = bestFirst(row)
  const picker = matches.length > 1 && (
    <SimpleSelect
      label="Which match to judge"
      short={`${matches.findIndex((m) => m.link.id === link.id) + 1} of ${matches.length}`}
      value={String(link.id)}
      onChange={(id) => onOpenMatch(Number(id))}
      options={matches.map(({ link, evidence: found }) => ({
        value: String(link.id),
        label: found?.title || found?.url || "Source",
        about: [found && siteOf(found.url), found?.published_on && longDay(found.published_on)].filter(Boolean).join(" · ") || "Official source",
        aside: <>{Math.round(link.score * 100)}%<span className="sr-only"> match</span></>,
      }))}
    />
  )
  return (
    <Half side="right" stamped labelledBy="desk-source" bar={{ title: ev ? siteOf(ev.url) : "Source", href: ev?.url, picker }}>
      <HalfName id="desk-source">The source{ev?.published_on && <>, <time dateTime={ev.published_on}>{longDay(ev.published_on)}</time></>}</HalfName>
      {ev && <HalfTitle>{ev.title ? <SourceText>{ev.title}</SourceText> : ev.url}</HalfTitle>}
      {quote && <Quote>{quote}</Quote>}
      {waiting && <Skeleton role="status" aria-label="Loading the quote" className="h-32 shrink-0 rounded-xl" />}
      {ev && (
        <>
          <EvidenceWarnings ev={ev} />
          {ev.progress_report && <OwnReport />}
          <div className="flex flex-col gap-1 text-sm text-muted-foreground">
            <p>{STATUS_SENTENCE[ev.status_hint]}</p>
            <p>{about}</p>
          </div>
        </>
      )}
      {!waiting && budgets.length > 0 && (
        <div className="flex flex-col gap-1 rounded-xl bg-soft p-3.5">
          <h4 className="text-sm font-[640] text-info">Money mentioned</h4>
          {budgets.slice(0, 4).map((b, i) => <BudgetLine key={i} b={b} />)}
        </div>
      )}
      {!waiting && <ModelNote note={note} />}
      {link.reasons.length > 0 && (
        <p className="flex gap-1.75 text-muted-foreground">
          <LightbulbIcon className="mt-0.75 size-4 shrink-0" aria-hidden="true" />
          <span><span className="sr-only">Why it was matched: </span>{link.reasons.join(", ")}</span>
        </p>
      )}
    </Half>
  )
}
