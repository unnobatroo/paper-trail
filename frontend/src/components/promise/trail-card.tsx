import { FileCheckIcon, FlagIcon, QuoteIcon, ScanSearchIcon, TriangleAlertIcon } from "lucide-react"

import type { Candidate, WorkspaceRow } from "@/api/client"
import { SourceText } from "@/components/bilingual"
import { Fold } from "@/components/fold"
import { PageLink } from "@/components/page-link"
import { RecordedSources } from "@/components/promise/recorded-sources"
import { TrailStep } from "@/components/promise/trail-step"
import { Quote } from "@/components/quote"
import { InfoTip } from "@/components/tips"
import { Card } from "@/components/ui/card"
import { day } from "@/lib/labels"
import { verdictOf } from "@/lib/overview"
import { cleanTitle } from "@/lib/rows"
import { completedOn, countedSources } from "@/lib/trail"

type Props = {
  row: WorkspaceRow
  /** The mentions a person confirmed. */
  promises: Candidate[]
  documents: Record<string, string>
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * The way from the promise to its proof: what was promised, when the official sites were searched,
 * what a person confirmed there, and whether it was completed. Suggested matches are never shown
 * as evidence here, only counted as open work.
 */
export function TrailCard({ row, promises, documents }: Props) {
  const tracked = verdictOf(row) !== null
  // the last search counts only once every part of the row was searched
  const searched = row.searched ? row.commitments.flatMap((c) => c.searched_at ?? []).sort().at(-1) : undefined
  const completed = verdictOf(row) === "done"
  const completedDay = completed && completedOn(row.trail)
  const [first, ...repeats] = promises
  const mention = (m: Candidate) => <PageLink url={documents[String(m.document_id)]} page={m.source_page} prefix="Strategy" />

  return (
    <Card aria-label="The trail" className="@min-[69rem]:pane">
      <ol>
        <TrailStep icon={QuoteIcon} title="Promised" reached aside={mention(first)}>
          <Quote marked>{first.source_excerpt}</Quote>
          {repeats.length > 0 && (
            <Fold summary={`Repeated in ${count(repeats.length, "other place")}`}>
              {repeats.map((m) => (
                <div key={m.id} className="flex flex-col gap-1">
                  <span className="text-sm text-muted-foreground">{mention(m)}</span>
                  <Quote marked className="text-[1.0625rem]">{m.source_excerpt}</Quote>
                </div>
              ))}
            </Fold>
          )}
        </TrailStep>

        {tracked && <TrailStep icon={ScanSearchIcon} title="Searched" reached={!!searched} aside={searched ? day(searched) : "Not in full yet"} />}

        {row.trail.map((t) => {
          const n = countedSources(t)
          return (
            <TrailStep
              key={t.commitment.id}
              icon={FileCheckIcon}
              title="On record"
              reached={n > 0}
              aside={n > 0 ? count(n, "source") : "Nothing found"}
              info={<InfoTip about="On record">Sources a person confirmed. No evidence found doesn't prove that nothing was done.</InfoTip>}
            >
              {row.trail.length > 1 && <p className="font-semibold"><SourceText>{cleanTitle(t.commitment.title, t.commitment.code)}</SourceText></p>}
              <RecordedSources t={t} />
            </TrailStep>
          )
        })}

        {row.trail.some((t) => t.findings.length > 0) && (
          <TrailStep icon={TriangleAlertIcon} title="Audit findings" reached>
            {row.trail.flatMap((t) => t.findings).map((x) => <p key={x} className="text-destructive">{x}</p>)}
          </TrailStep>
        )}

        {tracked && (
          <TrailStep
            icon={FlagIcon}
            title="Completed"
            reached={completed}
            aside={completed ? (completedDay ? day(completedDay) : "On record") : "Nothing on record yet"}
          />
        )}
      </ol>
      {row.pending.length > 0 && (
        <p className="flex items-center gap-1.5 border-t pt-3.5 text-muted-foreground">
          {count(row.pending.length, "possible source")} still to judge
          <InfoTip about="Possible sources">Found by the search. They count as evidence only once a person confirms them.</InfoTip>
        </p>
      )}
    </Card>
  )
}
