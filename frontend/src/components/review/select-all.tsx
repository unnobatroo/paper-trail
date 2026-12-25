import type { WorkspaceRow } from "@/api/client"
import { Checkbox } from "@/components/ui/checkbox"

type Props = { rows: WorkspaceRow[]; selected: Set<number>; onSelectMany: (ids: number[], on: boolean) => void }

/** The box that ticks every row of the list, in line with theirs. */
export function SelectAll({ rows, selected, onSelectMany }: Props) {
  const ticked = rows.filter((r) => selected.has(r.id)).length
  const all = ticked === rows.length
  return (
    <Checkbox
      aria-label="Select all shown"
      checked={all}
      indeterminate={ticked > 0 && !all}
      onCheckedChange={(on) => onSelectMany(rows.map((r) => r.id), on)}
    />
  )
}
