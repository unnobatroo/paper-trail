import { useEffect } from "react"
import { InboxIcon, Loader2Icon, SearchIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { SourceText } from "@/components/bilingual"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Card } from "@/components/ui/card"
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { STAGE_INFO, STATUS_LABEL, STATUS_TONE, type Tone } from "@/lib/labels"
import { TONE_INK } from "@/components/tone-badge"
import { usePrefs } from "@/lib/prefs"
import { pagesOf, quoteOf, rowCleanTitle, rowQuote, rowTitle } from "@/lib/rows"
import { cn } from "@/lib/utils"

type Props = {
  rows: WorkspaceRow[]
  /** Whether the stage is shown on each row: only when the list mixes stages. */
  showStage: boolean
  /** A search or a type is narrowing the list: an empty one says so. */
  filtered?: boolean
  cursor: number | null
  selected: Set<number>
  onOpen: (id: number) => void
  onSelectMany: (ids: number[], on: boolean) => void
  /** Start the evidence search for one row, from the list itself. */
  onSearch?: (row: WorkspaceRow) => void
  searchDisabled?: boolean
  /** Commitments an evidence search is running for right now. */
  searching?: Set<number>
}

// One header for the whole list, kept on screen while the rows scroll under it. Opaque: rows
// must not show through it (a translucent sticky header reads as overlapping text)
export const HEAD = "sticky top-0 z-10 h-9 border-b bg-background type-label"

/**
 * The strategy's page numbers of a row, as it would be cited: "p. 6", "p. 6, 138" for a repeated
 * passage, and for a passage repeated all over the strategy the first two and how many more.
 */
export function folio(row: WorkspaceRow): string {
  const pages = pagesOf(row)
  return pages.length <= 3 ? `p. ${pages.join(", ")}` : `p. ${pages.slice(0, 2).join(", ")} +${pages.length - 2}`
}

/** The page numbers as cited, with every page in the tooltip and for screen readers. */
function Folio({ row, className }: { row: WorkspaceRow; className?: string }) {
  const all = `p. ${pagesOf(row).join(", ")}`
  const short = folio(row)
  if (short === all) return <span className={className}>{short}</span>
  return (
    <span className={className} title={all}>
      <span aria-hidden="true">{short}</span>
      <span className="sr-only">{all}</span>
    </span>
  )
}

/** What a done row's sources report, if any of them says. */
const doneStatus = (row: WorkspaceRow) => row.trail.find((t) => t.status !== "unknown")?.status

/** The colour of what the last column says: the stage, or for a done row what its sources report. */
function statusTone(row: WorkspaceRow, showStage: boolean): Tone {
  if (!showStage && row.stage === "done") return STATUS_TONE[doneStatus(row) ?? ""] ?? "grey"
  return STAGE_INFO[row.stage].tone
}

/** What is left to do on this row, in words. */
function pending(row: WorkspaceRow): string {
  if (row.stage === "review") return `${row.pending.length} to review`
  if (row.stage === "done") {
    const status = doneStatus(row)
    if (status) return `Says: ${STATUS_LABEL[status]}`
    return row.evidence ? `${row.evidence} ${row.evidence === 1 ? "source" : "sources"}` : "Nothing found"
  }
  return ""
}

/**
 * The commitments in the order of the strategy, one entry each: page, title, and under it the
 * quote that makes it a commitment, so most can be judged without opening anything. A thin
 * trail runs down the page column, one node per commitment.
 */
export function Ledger({ rows, filtered, showStage, cursor, selected, onOpen, onSelectMany, onSearch, searchDisabled, searching }: Props) {
  // moving with the keyboard must never leave the row out of sight
  useEffect(() => {
    document.querySelector("tr[data-cursor]")?.scrollIntoView?.({ block: "nearest" })
  }, [cursor])
  if (!rows.length) {
    return (
      <Card className="type-secondary m-5 items-center gap-2 text-center">
        <InboxIcon className="size-8 text-muted-foreground/60" aria-hidden="true" />
        {filtered ? "Nothing matches these filters." : "Nothing to show here."}
      </Card>
    )
  }

  // the last column says what is left to do; it only exists when some row has something to say
  const trailing = showStage || rows.some((r) => pending(r) || (onSearch && !showStage && r.stage === "search"))
  const ids = rows.map((r) => r.id)
  const all = ids.every((id) => selected.has(id))
  const some = ids.some((id) => selected.has(id))

  return (
    // overflow-visible: the page's scroll area is what the sticky header sticks to
    <Table containerClassName="overflow-visible" className="table-fixed border-separate border-spacing-0">
      <TableCaption className="sr-only">Commitments, in the order of the strategy</TableCaption>
      <TableHeader>
        <TableRow className="border-0 hover:bg-transparent">
          <TableHead className={cn(HEAD, "w-11 pl-5")}>
            <Checkbox
              aria-label="Select all shown"
              checked={all}
              indeterminate={some && !all}
              onCheckedChange={(on) => onSelectMany(ids, on)}
            />
          </TableHead>
          <TableHead scope="col" className={cn(HEAD, "hidden w-24 sm:table-cell")}>Page</TableHead>
          <TableHead scope="col" className={HEAD}>Commitment</TableHead>
          {trailing && (
            <TableHead scope="col" className={cn(HEAD, "hidden w-40 pr-5 text-right lg:table-cell")}>
              {showStage ? "Stage" : rows.every((r) => r.stage === "done") ? "Result" : "To do"}
            </TableHead>
          )}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <LedgerRow
            key={row.id}
            row={row}
            showStage={showStage}
            trailing={trailing}
            isCursor={cursor === row.id}
            selected={selected.has(row.id)}
            busy={row.commitments.some((m) => searching?.has(m.id!))}
            onOpen={onOpen}
            onSelectMany={onSelectMany}
            onSearch={onSearch}
            searchDisabled={searchDisabled}
          />
        ))}
      </TableBody>
    </Table>
  )
}

type RowProps = Pick<Props, "showStage" | "onOpen" | "onSelectMany" | "onSearch" | "searchDisabled"> & {
  row: WorkspaceRow
  /** Whether the list has a last column. */
  trailing: boolean
  /** The row the keyboard is on, open in the pane beside the list. */
  isCursor: boolean
  selected: boolean
  /** An evidence search is running for it right now. */
  busy: boolean
}

/** One commitment. A click anywhere on it opens it; its box and its button do their own thing. */
function LedgerRow({ row, showStage, trailing, isCursor, selected, busy, onOpen, onSelectMany, onSearch, searchDisabled }: RowProps) {
  const { lang } = usePrefs()
  // the title and the quote under it come from the same mention
  const quote = quoteOf(row)
  const said = rowQuote(row, quote)
  const en = lang === "en" ? quote.note?.title_en : null
  const left = showStage ? STAGE_INFO[row.stage].label : pending(row)
  return (
    <TableRow
      data-state={selected ? "selected" : undefined}
      data-cursor={isCursor ? "" : undefined}
      onClick={() => onOpen(row.id)}
      className={cn(
        "scroll-mt-9 cursor-pointer transition-colors [&>td]:border-b [&>td]:py-2 [&>td]:align-top",
        isCursor ? "layer-raised hover:bg-raised" : "hover:bg-accent",
        selected && !isCursor && "bg-surface",
      )}
    >
      <TableCell
        className="cursor-pointer pl-5"
        onClick={(e) => {
          e.stopPropagation()
          // a click on the cell around the box counts as a click on the box
          if (e.target === e.currentTarget) onSelectMany([row.id], !selected)
        }}
      >
        <Checkbox
          className="mt-1"
          aria-label={`Select ${rowTitle(row, false, quote)}`}
          checked={selected}
          onCheckedChange={(on) => onSelectMany([row.id], on)}
        />
      </TableCell>
      <TableCell className="type-label type-num hidden leading-6 whitespace-normal sm:table-cell">
        <Folio row={row} />
      </TableCell>
      <TableCell className="whitespace-normal">
        <button
          type="button"
          className="type-body line-clamp-2 text-left font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
          aria-current={isCursor ? "true" : undefined}
        >
          {en && `${en} · `}
          <SourceText>{rowCleanTitle(row, quote)}</SourceText>
        </button>
        <Folio row={row} className="type-label type-num block sm:hidden" />
        {/* below desktop width the last column is gone: its word goes under the title */}
        {busy ? (
          <p className="type-label inline-flex items-center gap-1.5 text-info-ink lg:hidden">
            <Loader2Icon className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
            Searching…
          </p>
        ) : (
          left && <p className={cn("type-label lg:hidden", TONE_INK[statusTone(row, showStage)])}>{left}</p>
        )}
        {said && (
          <p className="type-secondary line-clamp-2 max-w-4xl">
            <SourceText>{said}</SourceText>
          </p>
        )}
      </TableCell>
      {trailing && (
        <TableCell className="type-label hidden pr-5 text-right leading-6 lg:table-cell">
          {busy ? (
            <span role="status" className="inline-flex items-center gap-1.5 text-info-ink">
              <Loader2Icon className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
              Searching…
            </span>
          ) : onSearch && row.stage === "search" && !showStage ? (
            <Button
              size="sm"
              variant="outline"
              disabled={searchDisabled}
              onClick={(e) => {
                e.stopPropagation()
                onSearch(row)
              }}
            >
              <SearchIcon data-icon="inline-start" />
              Find evidence
            </Button>
          ) : (
            <span className={TONE_INK[statusTone(row, showStage)]}>{left}</span>
          )}
        </TableCell>
      )}
    </TableRow>
  )
}
