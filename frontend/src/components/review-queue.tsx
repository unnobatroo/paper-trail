import { useEffect } from "react"

import type { LinkView, WorkspaceRow } from "@/api/client"
import { SourceText } from "@/components/bilingual"
import { Card } from "@/components/ui/card"
import { HEAD, folio } from "@/components/ledger"
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { REL_LABEL, REL_TONE } from "@/lib/labels"
import { ToneDot } from "@/components/tone-badge"
import { rowCleanTitle } from "@/lib/rows"
import { cn } from "@/lib/utils"

/** One match to judge, with the commitment it was found for. */
export type ReviewItem = { row: WorkspaceRow; match: LinkView }

/** Every pending match, commitment by commitment, the best match of each first. */
export function reviewItems(rows: WorkspaceRow[]): ReviewItem[] {
  return rows.flatMap((row) => [...row.pending].sort((a, b) => b.link.score - a.link.score).map((match) => ({ row, match })))
}

type Props = {
  items: ReviewItem[]
  cursor: number | null
  onOpen: (linkId: number) => void
}

/**
 * The matches waiting for a judgement, one row each, under the commitment they were found for:
 * the source, what the matcher thinks it shows, and how close the match is.
 */
export function ReviewQueue({ items, cursor, onOpen }: Props) {
  useEffect(() => {
    document.querySelector("tr[data-cursor]")?.scrollIntoView?.({ block: "nearest" })
  }, [cursor])
  if (!items.length) return <Card className="m-5"><p className="type-secondary">No matches are waiting for review.</p></Card>

  return (
    <Table containerClassName="overflow-visible" className="border-separate border-spacing-0">
      <TableCaption className="sr-only">Matches to review, under the commitment each was found for</TableCaption>
      <TableHeader>
        <TableRow className="border-0 hover:bg-transparent">
          <TableHead scope="col" className={cn(HEAD, "pl-5")}>Source</TableHead>
          <TableHead scope="col" className={cn(HEAD, "hidden w-44 lg:table-cell")}>Suggested</TableHead>
          <TableHead scope="col" className={cn(HEAD, "w-20 pr-5 text-right")}>Match</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map(({ row, match }, i) => {
          const ev = match.evidence
          const id = match.link.id!
          const isCursor = cursor === id
          const first = i === 0 || items[i - 1].row.id !== row.id
          return [
            first && (
              <TableRow key={`c${row.id}`} className="hover:bg-transparent">
                <TableCell colSpan={3} className="type-label border-b bg-surface pt-3 pl-5 whitespace-normal wrap-anywhere">
                  <SourceText>{rowCleanTitle(row)}</SourceText> · {folio(row)}
                </TableCell>
              </TableRow>
            ),
            <TableRow
              key={id}
              data-cursor={isCursor ? "" : undefined}
              onClick={() => onOpen(id)}
              className={cn(
                "scroll-mt-9 cursor-pointer transition-colors [&>td]:border-b [&>td]:py-2.5 [&>td]:align-top",
                isCursor ? "layer-raised hover:bg-raised" : "hover:bg-accent",
              )}
            >
              <TableCell className="pl-5 whitespace-normal wrap-anywhere">
                <button
                  type="button"
                  className="type-body text-left font-medium underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
                  aria-current={isCursor ? "true" : undefined}
                >
                  {ev?.title ? <SourceText>{ev.title}</SourceText> : ev?.url || "Source"}
                </button>
                <p className="type-label">{[ev?.publisher, ev?.published_on].filter(Boolean).join(" · ")}</p>
              </TableCell>
              <TableCell className="type-secondary hidden lg:table-cell">
                <span className="inline-flex items-center gap-2">
                  <ToneDot tone={REL_TONE[match.link.suggested_relationship] ?? "grey"} />
                  {REL_LABEL[match.link.suggested_relationship]}
                </span>
              </TableCell>
              <TableCell className="type-num pr-5 text-right">{Math.round(match.link.score * 100)}%</TableCell>
            </TableRow>,
          ]
        })}
      </TableBody>
    </Table>
  )
}
