import { SourceText } from "@/components/bilingual"
import { ListItem } from "@/components/review/list-item"
import { bestFirst, folio, rowCleanTitle, type ReviewItem } from "@/lib/rows"

type Props = {
  items: ReviewItem[]
  /** The match open on the desk. */
  cursor: number | null
  onOpen: (linkId: number) => void
}

/** The promises with matches to judge, one entry each. An entry opens its best match; the others are a step away on the desk. */
export function MatchList({ items, cursor, onOpen }: Props) {
  if (!items.length) return <p className="p-2.5 text-muted-foreground">No matches are waiting for a decision.</p>
  const rows = [...new Set(items.map((it) => it.row))]
  return (
    <ul aria-label="Promises with matches to judge">
      {rows.map((row) => {
        const n = row.pending.length
        return (
          <ListItem
            key={row.id}
            title={<SourceText>{rowCleanTitle(row)}</SourceText>}
            open={row.pending.some((m) => m.link.id === cursor)}
            onOpen={() => onOpen(bestFirst(row)[0].link.id!)}
          >
            <p className="text-xs text-muted-foreground">{folio(row)} · {n} {n === 1 ? "match" : "matches"}</p>
          </ListItem>
        )
      })}
    </ul>
  )
}
