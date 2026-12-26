import type { ReactNode } from "react"
import { CircleSlashIcon, Loader2Icon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { ResultMark } from "@/components/list/result-mark"
import { TopicList } from "@/components/topic-list"
import { Checkbox } from "@/components/ui/checkbox"
import { STAGE_INFO } from "@/lib/labels"
import { usePrefs } from "@/lib/prefs"
import { resultInWords } from "@/lib/results"
import { quoteOf, rowCleanTitle, rowQuote, rowTitle, type TopicGroup } from "@/lib/rows"

type Props = {
  groups: TopicGroup[]
  /** A search or a type is narrowing the list: an empty one says so. */
  filtered?: boolean
  /** The row open on the desk. */
  cursor: number | null
  onOpen: (id: number) => void
  selected: Set<number>
  /** Without it there is nothing to do with several rows at once, and none has a box to tick. */
  onSelectMany?: (ids: number[], on: boolean) => void
  /** Commitments an evidence search is running for right now. */
  searching?: Set<number>
}

/** Where a row stands, in words and, where that differs from row to row, as an icon. */
function standing(row: WorkspaceRow, busy: boolean): { mark?: ReactNode; status: string } {
  if (busy) return { mark: <Loader2Icon className="animate-spin text-info" aria-hidden="true" />, status: "Searching…" }
  if (row.stage === "rejected") return { mark: <CircleSlashIcon className="opacity-45" aria-hidden="true" />, status: STAGE_INFO.rejected.label }
  if (!row.verdict) return { status: STAGE_INFO[row.stage].label }
  return { mark: <ResultMark result={row.verdict} />, status: resultInWords(row.verdict, row.contract_changed) }
}

/** The promises of a stage. */
export function RowList({ groups, filtered, cursor, onOpen, selected, onSelectMany, searching }: Props) {
  const { lang } = usePrefs()
  if (!groups.length) return <p className="p-2.5 text-muted-foreground">{filtered ? "Nothing matches these filters." : "Nothing to show here."}</p>
  return (
    <TopicList
      label="Promises by topic"
      openId={cursor}
      onOpen={onOpen}
      groups={groups.map(({ topic, rows }) => {
        const ticked = rows.filter((row) => selected.has(row.id)).length
        return {
          topic,
          // a folded topic still says that something in it is ticked
          count: onSelectMany && ticked
            ? <>{ticked} of {rows.length}<span className="sr-only"> selected</span></>
            : <>{rows.length}<span className="sr-only"> {rows.length === 1 ? "promise" : "promises"}</span></>,
          entries: rows.map((row) => {
            // the title and the quote under it come from the same mention
            const quote = quoteOf(row)
            return {
              id: row.id,
              title: rowCleanTitle(row, quote),
              english: lang === "en" ? quote.note?.title_en ?? undefined : undefined,
              ...standing(row, row.commitments.some((m) => searching?.has(m.id!))),
              // the promise's own words, where they are what is being checked: most need no opening then
              quote: row.stage === "confirm" ? rowQuote(row, quote) ?? undefined : undefined,
              box: onSelectMany && (
                <Checkbox aria-label={`Select ${rowTitle(row, false, quote)}`} checked={selected.has(row.id)} onCheckedChange={(on) => onSelectMany([row.id], on)} />
              ),
            }
          }),
        }
      })}
    />
  )
}
