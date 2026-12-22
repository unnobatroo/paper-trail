import type { WorkspaceRow } from "@/api/client"
import { ToneBadge } from "@/components/tone-badge"
import { DEADLINES } from "@/lib/overview"

/** The year a commitment was promised by, in the colour of where that stands; nothing without one. */
export function DeadlineBadge({ row }: { row: WorkspaceRow }) {
  if (!row.deadline) return null
  const known = DEADLINES.find((d) => d.key === row.deadline)
  return (
    <ToneBadge tone={known?.tone} title={known?.hint}>
      {row.deadline === "passed" ? `Deadline ${row.deadline_year} passed` : `Due ${row.deadline_year}`}
    </ToneBadge>
  )
}
