import { NewspaperIcon } from "lucide-react"

import type { LinkView, WorkspaceRow } from "@/api/client"
import { ModelNote, SourceText } from "@/components/bilingual"
import { Chip } from "@/components/chip"
import { BudgetLine, EvidenceWarnings } from "@/components/evidence-bits"
import { Quote } from "@/components/quote"
import { SimpleSelect } from "@/components/simple-select"
import { SourceLink } from "@/components/source-link"
import { Card, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { STATUS_SENTENCE, day, evidenceKind } from "@/lib/labels"
import { bestFirst } from "@/lib/rows"

const percent = (score: number) => `${Math.round(score * 100)}%`

type Props = {
  row: WorkspaceRow
  /** The match, with its details once they are loaded. */
  view: LinkView
  /** The quote is still on its way. */
  waiting: boolean
  onOpenMatch: (linkId: number) => void
}

/** The source on the desk: what an official site says that may be about the promise, and why it was matched. */
export function SourceCard({ row, view, waiting, onOpenMatch }: Props) {
  const { link, evidence: ev, budgets, note } = view
  const quote = ev?.status_excerpt || ev?.snippet
  const about = ev && [ev.publisher, evidenceKind(ev.url, ev.title)].filter(Boolean).join(" · ")
  return (
    <Card aria-labelledby="desk-source">
      <CardTitle id="desk-source" icon={NewspaperIcon} aside={ev?.published_on && <time dateTime={ev.published_on}>{day(ev.published_on)}</time>}>
        The source
      </CardTitle>
      {row.pending.length > 1 && (
        <SimpleSelect
          label="Which match to judge"
          value={String(link.id)}
          onChange={(id) => onOpenMatch(Number(id))}
          options={bestFirst(row).map((m, i) => ({
            value: String(m.link.id),
            label: `${i + 1} of ${row.pending.length} · ${percent(m.link.score)} · ${m.evidence?.title || m.evidence?.url || "Source"}`,
          }))}
        />
      )}
      {ev && <h3 className="type-title">{ev.title ? <SourceText>{ev.title}</SourceText> : ev.url}</h3>}
      {quote && <Quote>{quote}</Quote>}
      {waiting && <Skeleton role="status" aria-label="Loading the quote" className="h-32 shrink-0 rounded-xl" />}
      {ev && (
        <>
          <EvidenceWarnings ev={ev} />
          <div className="flex flex-col gap-1 text-sm text-muted-foreground">
            <p>{STATUS_SENTENCE[ev.status_hint]}</p>
            <p>{about}</p>
            <div className="text-foreground"><SourceLink url={ev.url} title={ev.title} /></div>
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
        <ul aria-label="Why it was matched" className="mt-auto flex flex-wrap gap-2">
          {link.reasons.map((reason) => <li key={reason}><Chip><span className="inline-block first-letter:uppercase">{reason}</span></Chip></li>)}
        </ul>
      )}
    </Card>
  )
}
