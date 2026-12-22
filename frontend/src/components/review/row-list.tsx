import type { WorkspaceRow } from "@/api/client"
import { RowEntry, type RowEntryActions } from "@/components/review/row-entry"

type Props = RowEntryActions & {
  rows: WorkspaceRow[]
  /** A search or a type is narrowing the list: an empty one says so. */
  filtered?: boolean
  /** The row open on the desk. */
  cursor: number | null
  selected: Set<number>
  /** Commitments an evidence search is running for right now. */
  searching?: Set<number>
}

/** The rows of a stage, in the order of the strategy. */
export function RowList({ rows, filtered, cursor, selected, searching, ...actions }: Props) {
  if (!rows.length) return <p className="p-2.5 text-muted-foreground">{filtered ? "Nothing matches these filters." : "Nothing to show here."}</p>
  return (
    <ul aria-label="Commitments, in the order of the strategy">
      {rows.map((row) => (
        <RowEntry
          key={row.id}
          row={row}
          open={cursor === row.id}
          selected={selected.has(row.id)}
          busy={row.commitments.some((m) => searching?.has(m.id!))}
          {...actions}
        />
      ))}
    </ul>
  )
}
