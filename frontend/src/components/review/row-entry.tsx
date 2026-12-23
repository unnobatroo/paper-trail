import { useContext } from "react"
import { Loader2Icon, SearchIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { SourceText } from "@/components/bilingual"
import { TONE_TEXT } from "@/components/chip"
import { ResultTag } from "@/components/list/result-tag"
import { ListItem } from "@/components/review/list-item"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { STAGE_INFO, STATUS_LABEL, STATUS_TONE, type Tone } from "@/lib/labels"
import { usePrefs } from "@/lib/prefs"
import { StrategyMapContext } from "@/lib/strategy-map"
import { folio, pagesOf, quoteOf, rowCleanTitle, rowQuote, rowTitle } from "@/lib/rows"

export type RowEntryActions = {
  /** Each row is a card with its page and its result, as in the public list. */
  cards?: boolean
  /** Whether the stage is named on each row: only when the list mixes stages. */
  showStage: boolean
  onOpen: (id: number) => void
  onSelectMany: (ids: number[], on: boolean) => void
  /** Start the evidence search for one row, from the list itself. */
  onSearch?: (row: WorkspaceRow) => void
  searchDisabled?: boolean
}

/** What the last word on a row is, and its colour: its stage where stages are mixed, else what its sources report. */
function standing(row: WorkspaceRow, showStage: boolean): { word: string; tone: Tone } | null {
  if (showStage) return { word: STAGE_INFO[row.stage].label, tone: STAGE_INFO[row.stage].tone }
  if (row.stage !== "done") return null
  const status = row.trail.find((t) => t.status !== "unknown")?.status
  if (status) return { word: `Says: ${STATUS_LABEL[status]}`, tone: STATUS_TONE[status] ?? "grey" }
  return { word: row.evidence ? `${row.evidence} ${row.evidence === 1 ? "source" : "sources"}` : "Nothing found", tone: "grey" }
}

type Props = RowEntryActions & {
  row: WorkspaceRow
  open: boolean
  selected: boolean
  /** An evidence search is running for it right now. */
  busy: boolean
}

/** One row of a stage: its box, its title, its page, and what is left to do or was found. */
export function RowEntry({ row, open, selected, busy, cards = false, showStage, onOpen, onSelectMany, onSearch, searchDisabled }: Props) {
  const { lang } = usePrefs()
  // the title and the quote under it come from the same mention
  const quote = quoteOf(row)
  // the promise's own words, where they are what is being checked: most need no opening then
  const said = row.stage === "confirm" ? rowQuote(row, quote) : null
  const en = lang === "en" ? quote.note?.title_en : null
  const last = standing(row, showStage)
  const pages = pagesOf(row)
  const marks = useContext(StrategyMapContext)?.marks
  const page = cards ? { mention: quote, page: quote.source_page, lines: marks?.find((m) => m.candidate_id === quote.id)?.boxes ?? [] } : undefined

  return (
    <ListItem
      open={open}
      page={page}
      onOpen={() => onOpen(row.id)}
      title={<>{en && `${en} · `}<SourceText>{rowCleanTitle(row, quote)}</SourceText></>}
      before={
        // a click on the space around the box counts as a click on the box
        <span
          data-slot="select-row"
          className="relative z-1 -m-2.5 mr-0 cursor-pointer p-2.5 pr-0 pointer-coarse:pr-2"
          onClick={(e) => e.target === e.currentTarget && onSelectMany([row.id], !selected)}
        >
          <Checkbox className="mt-0.5" aria-label={`Select ${rowTitle(row, false, quote)}`} checked={selected} onCheckedChange={(on) => onSelectMany([row.id], on)} />
        </span>
      }
    >
      <p className="flex flex-wrap gap-x-1.5 text-sm text-muted-foreground">
        <span title={pages.length > 3 ? `Pages ${pages.join(", ")}` : undefined}>{folio(row)}</span>
        {!busy && last && <><span aria-hidden="true">·</span><span className={TONE_TEXT[last.tone]}>{last.word}</span></>}
        {busy && (
          <span role="status" className="inline-flex items-center gap-1.5 text-info">
            <Loader2Icon className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
            Searching…
          </span>
        )}
      </p>
      {cards && row.verdict && <ResultTag result={row.verdict} className="mt-1 px-2.25 py-0.5 text-xs" />}
      {said && <p className="line-clamp-2 font-source text-[1rem] leading-snug text-muted-foreground"><SourceText>{said}</SourceText></p>}
      {!busy && onSearch && row.stage === "search" && !showStage && (
        <Button size="sm" variant="secondary" className="relative z-1 mt-1" disabled={searchDisabled} onClick={() => onSearch(row)}>
          <SearchIcon />
          Find evidence
        </Button>
      )}
    </ListItem>
  )
}
