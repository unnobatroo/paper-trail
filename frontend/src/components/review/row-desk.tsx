import { useLayoutEffect, useRef, useState } from "react"

import type { Commitment, WorkspaceRow } from "@/api/client"
import { MentionDesk } from "@/components/review/mention-desk"
import { RecordDesk } from "@/components/review/record-desk"
import { SimpleSelect } from "@/components/simple-select"
import { shown } from "@/lib/rows"
import type { VerdictStamp } from "@/lib/verdict-stamp"

type Props = {
  row: WorkspaceRow
  documents: Record<string, string>
  commitments: Commitment[]
  position?: string
  searching: boolean
  onSearch: (row: WorkspaceRow) => void
  /** A mention was confirmed or rejected here; the next row can take its place. */
  onDecided: (stamp: VerdictStamp) => void
  /** Take this commitment's matches to be judged. */
  onReview: (row: WorkspaceRow) => void
}

const MENTION_STATUS: Record<string, string> = { accepted: "confirmed", rejected: "rejected", unreviewed: "to confirm" }

/** One row on the desk: to confirm it, or to see what is on record for it. */
export function RowDesk({ row, documents, commitments, onDecided, ...record }: Props) {
  const [picked, setPicked] = useState<number | undefined>()
  // a decision that comes through late doesn't take away the mention picked since
  const pickedNow = useRef(picked)
  useLayoutEffect(() => {
    pickedNow.current = picked
  }, [picked])
  // past confirming, it opens on a mention that became a commitment, so there is a record
  const c = shown(row, picked ?? (row.stage === "confirm" ? undefined : row.trail[0]?.commitment.candidate_id ?? undefined))
  const picker = row.group.length > 1 && (
    <SimpleSelect
      label="Which mention to show"
      // confirmed is what one expects past the first step, so only the others say what they are
      short={<>Page {c.source_page} · {row.group.indexOf(c) + 1} of {row.group.length}{row.stage !== "confirm" && c.review_status !== "accepted" && <b className="ml-1.5 font-semibold text-warning">{MENTION_STATUS[c.review_status] ?? "to confirm"}</b>}</>}
      className="-ml-3 border-transparent"
      value={String(c.id)}
      onChange={(v) => setPicked(Number(v))}
      options={row.group.map((m) => ({
        value: String(m.id),
        label: `Page ${m.source_page}`,
        aside: MENTION_STATUS[m.review_status] ?? "to confirm",
      }))}
    />
  )
  const shared = { row, mention: c, picker, pdfUrl: documents[String(c.document_id)] }

  return row.stage === "confirm"
    ? <MentionDesk key={c.id} {...shared} commitments={commitments} position={record.position} onDecided={(stamp) => { if (pickedNow.current === picked) onDecided(stamp) }} />
    : <RecordDesk {...shared} {...record} />
}
