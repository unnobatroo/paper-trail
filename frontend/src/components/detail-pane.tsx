import { useState } from "react"
import { ClipboardCheckIcon, LockIcon, SearchIcon } from "lucide-react"

import type { Commitment, WorkspaceRow } from "@/api/client"
import { Bilingual } from "@/components/bilingual"
import { CandidateDetail } from "@/components/candidate-detail"
import { InfoTip } from "@/components/info-tip"
import { KindLabel } from "@/components/kind-label"
import { SimpleSelect } from "@/components/simple-select"
import { TrailDetail } from "@/components/trail-detail"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { pageLink } from "@/lib/labels"
import { useCanReview } from "@/lib/can-review"
import { rowCleanTitle, shown } from "@/lib/rows"

type Props = {
  row: WorkspaceRow
  documents: Record<string, string>
  commitments: Commitment[]
  searching: boolean
  onSearch: (commitmentIds: number[]) => void
  /** A mention was confirmed or rejected here; the workspace moves on to the next row. */
  onDecided?: () => void
  /** Take this commitment's matches to the review queue. */
  onReview?: (row: WorkspaceRow) => void
}

const MENTION_STATUS: Record<string, string> = { accepted: "confirmed", rejected: "rejected", unreviewed: "to confirm" }

/** Everything about one commitment: where it came from, what's left to do, and its paper trail. */
export function DetailPane({ row, documents, commitments, searching, onSearch, onDecided, onReview }: Props) {
  const [picked, setPicked] = useState<number | undefined>()
  const canReview = useCanReview()
  // outside To confirm the pane opens on a mention that became a commitment, so there is a trail
  const c = shown(row, picked ?? (row.stage === "confirm" ? undefined : row.trail[0]?.commitment.candidate_id ?? undefined))
  const page = pageLink(documents[String(c.document_id)], c.source_page)
  const searchable = row.searchable && row.commitments.length > 0
  const searchedBefore = row.pending.length > 0 || row.evidence > 0
  // each confirmed mention became a commitment of its own; the pane follows the mention shown
  // a confirmed mention shares the row's commitment (a repeated passage is one commitment);
  // a rejected or open one has no trail
  const trail =
    row.trail.find((t) => t.commitment.candidate_id === c.id) ??
    (c.review_status === "accepted" ? row.trail[0] : undefined)

  return (
    <div className="flex min-h-full flex-col gap-4 p-5">
      <Card className="gap-3">
        <p className="type-label flex flex-wrap items-center gap-x-2">
          <KindLabel kind={row.kind} />
          <span aria-hidden="true">·</span>
          {page.href ? (
            <a href={page.href} target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline pointer-coarse:min-h-11">
              {page.text}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            <span>{page.text}</span>
          )}
        </p>

        <h2 data-detail-title tabIndex={-1} className="-mt-2 text-xl font-semibold tracking-tight text-balance outline-none">
          <Bilingual text={rowCleanTitle(row, c)} en={c.note?.title_en} />
        </h2>

        {!canReview && (
          <p role="note" className="type-secondary flex items-center gap-1.5 text-info-ink">
            <LockIcon className="size-3.5 shrink-0" aria-hidden="true" />
            Read-only
            <InfoTip about="Read-only">You can browse everything. Deciding needs the review key, which you add in Settings.</InfoTip>
          </p>
        )}

        {row.group.length > 1 && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="type-label">{row.group.length} mentions; showing</span>
            <SimpleSelect
              label="Which mention to show"
              value={String(c.id)}
              onChange={(v) => setPicked(Number(v))}
              options={row.group.map((m) => ({
                value: String(m.id),
                label: `Page ${m.source_page} · ${MENTION_STATUS[m.review_status] ?? "to confirm"}`,
              }))}
            />
          </div>
        )}

        {row.stage !== "confirm" && (searchable || (row.pending.length > 0 && onReview)) && (
          <div className="flex flex-wrap gap-2">
            {row.pending.length > 0 && onReview && (
              <Button onClick={() => onReview(row)}>
                <ClipboardCheckIcon data-icon="inline-start" />
                Review {row.pending.length} {row.pending.length === 1 ? "match" : "matches"}
              </Button>
            )}
            {searchable && (
              <Button variant="outline" disabled={!canReview || searching} onClick={() => onSearch(row.commitments.map((m) => m.id!))}>
                <SearchIcon data-icon="inline-start" />
                {searchedBefore ? "Search again" : "Find evidence"}
              </Button>
            )}
          </div>
        )}
      </Card>

      {row.stage === "confirm" ? (
        <CandidateDetail key={c.id} c={c} commitments={commitments} pdfUrl={documents[String(c.document_id)]} onDecided={onDecided} />
      ) : trail ? (
        <TrailDetail key={trail.commitment.id} t={trail} />
      ) : (
        <Card><p className="type-secondary">Nothing recorded for this commitment.</p></Card>
      )}
    </div>
  )
}
