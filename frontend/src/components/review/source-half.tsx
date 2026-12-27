import { FileTextIcon, LandmarkIcon, LightbulbIcon, WalletIcon } from "lucide-react"

import type { LinkView, WorkspaceRow } from "@/api/client"
import { ModelNote, SourceText } from "@/components/bilingual"
import { EvidenceWarnings } from "@/components/evidence-bits"
import { Fact, Facts } from "@/components/fact"
import { Quote } from "@/components/quote"
import { Half, HalfName, HalfTitle } from "@/components/review/half"
import { SimpleSelect } from "@/components/simple-select"
import { Skeleton } from "@/components/ui/skeleton"
import { OWN_REPORT, STATUS_SENTENCE, evidenceKind, longDay, sums, whySuggested } from "@/lib/labels"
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
  const why = whySuggested(link.reasons)
  const money = waiting ? [] : sums(budgets)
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
    <Half
      side="right"
      className="self-start max-h-full @max-[44rem]:self-stretch"
      stamped
      labelledBy="desk-source"
      bar={{ title: ev ? siteOf(ev.url) : "Source", href: ev?.url, picker }}
      // what it is and why it is here, before anyone reads on
      head={
        <>
          <HalfName id="desk-source"><span className={ev?.published_on ? "sr-only" : undefined}>The source </span>{ev?.published_on && <time dateTime={ev.published_on}>{longDay(ev.published_on)}</time>}</HalfName>
          {ev && <HalfTitle>{ev.title ? <SourceText>{ev.title}</SourceText> : ev.url}</HalfTitle>}
          {ev && <EvidenceWarnings ev={ev} />}
          <Facts className="gap-1 text-sm">
            {ev && <Fact icon={LandmarkIcon} label="Published by">{[ev.publisher, evidenceKind(ev.url, ev.title)].filter(Boolean).join(" · ")}{ev.progress_report && ` · ${OWN_REPORT}`}</Fact>}
            {/* the sums say it themselves */}
            {ev && !(ev.status_hint === "budget_evidence" && money.length) && <Fact icon={FileTextIcon} label="What it says">{STATUS_SENTENCE[ev.status_hint]}</Fact>}
            {money.map((sum) => <Fact key={sum} icon={WalletIcon} label="Money mentioned">{sum}</Fact>)}
            {why && <Fact icon={LightbulbIcon} label="Why it was suggested">{why}</Fact>}
          </Facts>
        </>
      }
    >
      {quote && <Quote>{quote}</Quote>}
      {waiting && <Skeleton role="status" aria-label="Loading the quote" className="h-32 shrink-0 rounded-xl" />}
      {!waiting && <ModelNote note={note} />}
    </Half>
  )
}
