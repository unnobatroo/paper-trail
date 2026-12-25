import type { ReactNode } from "react"
import { ScaleIcon, SearchIcon } from "lucide-react"

import type { Candidate, WorkspaceRow } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { ModelNote } from "@/components/bilingual"
import { ContractNote } from "@/components/evidence-bits"
import { GapsCard } from "@/components/promise/gaps-card"
import { Glance } from "@/components/promise/glance"
import { RecordedSources } from "@/components/promise/recorded-sources"
import { ActionCard } from "@/components/review/action-card"
import { Desk } from "@/components/review/desk"
import { DoneMark } from "@/components/review/done-mark"
import { Half, HalfName } from "@/components/review/half"
import { OwnerSelect } from "@/components/review/owner-select"
import { PromiseHalf } from "@/components/review/promise-half"
import { Button } from "@/components/ui/button"
import { useCanReview } from "@/lib/can-review"
import { counted, longDay } from "@/lib/labels"
import { rowCleanTitle } from "@/lib/rows"
import { isChecked } from "@/lib/results"
import { inDateOrder } from "@/lib/trail"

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
  const searchable = !useMeta().data?.sources_only && row.searchable && row.commitments.length > 0
  const waiting = row.pending.length
  // what the API asks for before a promise can be marked as done
  const direct = row.trail.some((t) => t.relationships.includes("direct_implementation"))
  // the record follows the mention shown. a confirmed one without a trail of its own shares the
  // row's (a repeated passage is one commitment); a rejected one has none
  const trail = row.trail.find((t) => t.commitment.candidate_id === mention.id)
    ?? (mention.review_status === "accepted" ? row.trail[0] : undefined)
  const sources = trail ? inDateOrder(trail).counted.length : 0

  return (
    <Desk
      action={(searchable || waiting > 0 || direct) && (
        <ActionCard
          aria-label="What next"
          aside={position}
          question={
            <>
              {row.done_at && <p className="font-[600] text-foreground">Marked done <time dateTime={row.done_at}>{longDay(row.done_at)}</time></p>}
              {row.contract_changed && <ContractNote />}
            </>
          }
          buttons={
            <>
              {waiting > 0 && (
                <Button size="lg" onClick={() => onReview(row)}>
                  <ScaleIcon />
                  Judge {counted(waiting, "match", "matches")}
                </Button>
              )}
              {searchable && (
                <Button size="lg" variant={waiting > 0 ? "secondary" : "default"} disabled={!canReview || searching} onClick={() => onSearch(row)}>
                  <SearchIcon />
                  {waiting > 0 || row.evidence > 0 ? "Search again" : "Find evidence"}
                </Button>
              )}
              {canReview && direct && <DoneMark promiseId={row.id} title={rowCleanTitle(row, mention)} marked={!!row.done_at} />}
            </>
          }
        />
      )}
    >
      <PromiseHalf row={row} mention={mention} pdfUrl={pdfUrl} quote={mention.source_excerpt} picker={picker} pictured>
        <ModelNote note={mention.note} />
      </PromiseHalf>
      <Half side="right" labelledBy="desk-record" bar={{ title: sources ? counted(sources, "confirmed source") : "No confirmed sources" }}>
        <HalfName id="desk-record">On record</HalfName>
        {trail && <RecordedSources t={trail} />}
        {!trail?.evidence.length && <p className="text-muted-foreground">{trail ? "No sources yet." : "Nothing recorded for this promise."}</p>}
        {trail?.findings.map((x) => <p key={x} className="text-destructive">{x}</p>)}
        {trail && <Glance t={trail} checked={!!row.verdict && isChecked(row.verdict)} ownerField={<OwnerSelect commitment={trail.commitment} />} />}
        {trail && <GapsCard gaps={trail.gaps} />}
      </Half>
    </Desk>
  )
}
