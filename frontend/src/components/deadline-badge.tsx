import { CalendarIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { Chip } from "@/components/chip"
import { Explained } from "@/components/tips"
import { DEADLINES } from "@/lib/overview"

type Props = {
  row: WorkspaceRow
  /** Answer for itself on hover, tap and Enter; in a long list a tooltip is enough. */
  explained?: boolean
}

/** The year a promise was made for, in the colour of where that stands; nothing without one. */
export function DeadlineBadge({ row, explained = false }: Props) {
  if (!row.deadline) return null
  const known = DEADLINES.find((d) => d.key === row.deadline)
  const Icon = known?.icon ?? CalendarIcon
  const chip = (
    <Chip tone={known?.tone} title={explained ? undefined : known?.hint}>
      <Icon aria-hidden="true" />
      {row.deadline === "passed" ? `Deadline ${row.deadline_year} passed` : `Due ${row.deadline_year}`}
    </Chip>
  )
  if (!explained || !known) return chip
  return <Explained about={known.label} info={`${known.hint}.`}>{chip}</Explained>
}
