import { CalendarIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { BADGE_TRIGGER, Explained } from "@/components/info-tip"
import { ToneBadge } from "@/components/tone-badge"
import { DEADLINES } from "@/lib/overview"

type Props = {
  row: WorkspaceRow
  /** Answer for itself on hover, tap and Enter; in a long list a tooltip is enough. */
  explained?: boolean
}

/** The year a commitment was promised by, in the colour of where that stands; nothing without one. */
export function DeadlineBadge({ row, explained = false }: Props) {
  if (!row.deadline) return null
  const known = DEADLINES.find((d) => d.key === row.deadline)
  const Icon = known?.icon ?? CalendarIcon
  const badge = (
    <ToneBadge tone={known?.tone} title={explained ? undefined : known?.hint}>
      <Icon aria-hidden="true" />
      {row.deadline === "passed" ? `Deadline ${row.deadline_year} passed` : `Due ${row.deadline_year}`}
    </ToneBadge>
  )
  if (!explained || !known) return badge
  return (
    <Explained about={known.label} info={`${known.hint}.`} className={BADGE_TRIGGER}>
      {badge}
    </Explained>
  )
}
