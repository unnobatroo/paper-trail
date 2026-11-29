import { useState } from "react"
import { LockIcon, SearchIcon } from "lucide-react"

import type { Commitment, WorkspaceRow } from "@/api/client"
import { Bilingual } from "@/components/bilingual"
import { CandidateDetail } from "@/components/candidate-detail"
import { SimpleSelect } from "@/components/simple-select"
import { TrailDetail } from "@/components/trail-detail"
import { Button } from "@/components/ui/button"
import { KIND_LABEL, pageLink } from "@/lib/labels"
import { useCanReview } from "@/lib/can-review"
import { cleanTitle, shown } from "@/lib/rows"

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

/** Everything about one commitment: where it came from, what's left to do, and its paper trail. */
export function DetailPane({ row, documents, commitments, searching, onSearch, onDecided, onReview }: Props) {
  const [picked, setPicked] = useState<number | undefined>()
  const canReview = useCanReview()
  const c = shown(row, picked)
  const page = pageLink(documents[String(c.document_id)], c.source_page)
  const searchable = row.searchable && row.commitments.length > 0
  const searchedBefore = row.pending.length > 0 || row.evidence > 0

  return (
    <div className="flex min-h-full flex-col gap-3 p-5">
      <p className="type-label flex flex-wrap items-center gap-x-2">
        <span>{KIND_LABEL[row.kind]}</span>
        <span aria-hidden="true">·</span>
        {page.href ? (
          <a href={page.href} target="_blank" rel="noreferrer" className="underline-offset-4 hover:text-foreground hover:underline">
            {page.text}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <span>{page.text}</span>
        )}
      </p>

      <h2 className="type-title">
        <Bilingual text={cleanTitle(row.title, c.code)} en={c.note?.title_en} />
      </h2>

      {!canReview && (
        <p role="note" className="type-secondary flex items-start gap-1.5 text-info-ink">
          <LockIcon className="mt-1 size-3.5 shrink-0" aria-hidden="true" />
          Read-only. You can browse everything; deciding needs the review key, which you add in Settings.
        </p>
      )}

      {row.group.length > 1 && (
        <SimpleSelect
          label="Source mention"
          value={String(c.id)}
          onChange={(v) => setPicked(Number(v))}
          options={row.group.map((m) => ({
            value: String(m.id),
            label: `p.${m.source_page} · ${m.review_status === "accepted" ? "confirmed" : m.review_status === "rejected" ? "rejected" : "needs review"} · mention ${m.id}`,
          }))}
        />
      )}

      {row.stage === "confirm" ? (
        <CandidateDetail key={c.id} c={c} commitments={commitments} pdfUrl={documents[String(c.document_id)]} onDecided={onDecided} />
      ) : (
        <>
          {searchable && (
            <Button
              variant="outline"
              className="self-start"
              disabled={!canReview || searching}
              onClick={() => onSearch(row.commitments.map((m) => m.id!))}
            >
              <SearchIcon data-icon="inline-start" />
              {searchedBefore ? "Search again" : "Find evidence"}
            </Button>
          )}
          {row.pending.length > 0 && onReview && (
            <Button className="self-start" onClick={() => onReview(row)}>
              Review {row.pending.length} {row.pending.length === 1 ? "match" : "matches"}
            </Button>
          )}
          <section aria-labelledby="trail-heading" className="flex flex-col gap-3">
            <h3 id="trail-heading" className="type-body font-medium">
              Paper trail ({row.evidence})
            </h3>
            {row.trail.length ? (
              row.trail.map((t) => <TrailDetail key={t.commitment.id} t={t} />)
            ) : (
              <p className="text-muted-foreground">Nothing recorded for this commitment.</p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
