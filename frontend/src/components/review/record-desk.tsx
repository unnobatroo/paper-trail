import type { ReactNode } from "react"
import { FileCheckIcon, ScaleIcon, SearchIcon } from "lucide-react"

import type { Candidate, WorkspaceRow } from "@/api/client"
import { ModelNote } from "@/components/bilingual"
import { GapsCard } from "@/components/promise/gaps-card"
import { Glance } from "@/components/promise/glance"
import { RecordedSources } from "@/components/promise/recorded-sources"
import { ActionCard } from "@/components/review/action-card"
import { Desk } from "@/components/review/desk"
import { PromiseCard } from "@/components/review/promise-card"
import { SourcePage } from "@/components/source-page"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { useCanReview } from "@/lib/can-review"
import { countedSources } from "@/lib/trail"

type Props = {
  row: WorkspaceRow
  mention: Candidate
  picker?: ReactNode
  pdfUrl?: string
  position?: string
  /** A search is running somewhere: one at a time. */
  searching: boolean
  onSearch: (row: WorkspaceRow) => void
  /** Take this commitment's matches to be judged. */
  onReview: (row: WorkspaceRow) => void
}

/** A promise that is past confirming, beside what is on record for it so far. */
export function RecordDesk({ row, mention, picker, pdfUrl, position, searching, onSearch, onReview }: Props) {
  const canReview = useCanReview()
  const searchable = row.searchable && row.commitments.length > 0
  const waiting = row.pending.length
  // the record follows the mention shown. a confirmed one without a trail of its own shares the
  // row's (a repeated passage is one commitment); a rejected one has none
  const trail = row.trail.find((t) => t.commitment.candidate_id === mention.id)
    ?? (mention.review_status === "accepted" ? row.trail[0] : undefined)
  const sources = trail ? countedSources(trail) : 0

  return (
    <Desk
      action={(searchable || waiting > 0) && (
        <ActionCard
          aria-label="What next"
          aside={position}
          buttons={
            <>
              {waiting > 0 && (
                <Button size="lg" onClick={() => onReview(row)}>
                  <ScaleIcon />
                  Judge {waiting} {waiting === 1 ? "match" : "matches"}
                </Button>
              )}
              {searchable && (
                <Button size="lg" variant={waiting > 0 ? "secondary" : "default"} disabled={!canReview || searching} onClick={() => onSearch(row)}>
                  <SearchIcon />
                  {waiting > 0 || row.evidence > 0 ? "Search again" : "Find evidence"}
                </Button>
              )}
            </>
          }
        />
      )}
    >
      <PromiseCard row={row} mention={mention} pdfUrl={pdfUrl} quote={mention.source_excerpt} picker={picker}>
        <ModelNote note={mention.note} />
        <SourcePage key={mention.id} candidateId={mention.id!} pdfUrl={pdfUrl} page={mention.source_page} />
      </PromiseCard>
      <div className="flex min-w-0 flex-col gap-3 rounded-2xl">
        <Card aria-labelledby="desk-record">
          <CardTitle id="desk-record" icon={FileCheckIcon} aside={sources > 0 && `${sources} ${sources === 1 ? "source" : "sources"}`}>On record</CardTitle>
          {trail && <RecordedSources t={trail} />}
          {!trail?.evidence.length && <p className="text-muted-foreground">{trail ? "No sources yet." : "Nothing recorded for this commitment."}</p>}
          {trail?.findings.map((x) => <p key={x} className="text-destructive">{x}</p>)}
        </Card>
        {trail && <Glance t={trail} editable />}
        {trail && <GapsCard gaps={trail.gaps} />}
      </div>
    </Desk>
  )
}
