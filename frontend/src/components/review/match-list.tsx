import { CircleCheckIcon, CircleIcon } from "lucide-react"

import { TopicList } from "@/components/topic-list"
import { bestFirst, rowCleanTitle, type TopicGroup } from "@/lib/rows"

type Props = {
  groups: TopicGroup[]
  /** The promises whose last match was decided in this visit. */
  checked: Set<number>
  /** The match open on the desk. */
  cursor: number | null
  onOpen: (linkId: number) => void
}

/** The promises with matches to judge. A promise opens its best match; the others are a step away on the desk. */
export function MatchList({ groups, checked, cursor, onOpen }: Props) {
  if (!groups.length) return <p className="p-2.5 text-muted-foreground">No matches are waiting for a decision.</p>
  const rows = groups.flatMap((g) => g.rows)
  return (
    <TopicList
      label="Promises with matches to judge"
      openId={rows.find((row) => row.pending.some((m) => m.link.id === cursor))?.id ?? null}
      onOpen={(id) => onOpen(bestFirst(rows.find((row) => row.id === id)!)[0].link.id!)}
      groups={groups.map(({ topic, rows }) => {
        const done = rows.filter((row) => checked.has(row.id)).length
        return {
          topic,
          count: done ? <>{done} of {rows.length}<span className="sr-only"> checked</span></> : <>{rows.length}<span className="sr-only"> to check</span></>,
          entries: rows.map((row) => {
            const muted = checked.has(row.id)
            const n = row.pending.length
            return {
              id: row.id,
              title: rowCleanTitle(row),
              muted,
              status: muted ? "checked" : undefined,
              mark: muted
                ? <CircleCheckIcon className="text-success" strokeWidth={2.4} aria-hidden="true" />
                : <CircleIcon className="opacity-35" aria-hidden="true" />,
              aside: !muted && n > 1 && <span className="text-sm tabular-nums opacity-75"><span aria-hidden="true">{n}</span><span className="sr-only">, {n} matches</span></span>,
            }
          }),
        }
      })}
    />
  )
}
