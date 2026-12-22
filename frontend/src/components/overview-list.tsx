import { DownloadIcon, ListChecksIcon, XIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { DeadlineBadge } from "@/components/deadline-badge"
import { KindLabel } from "@/components/kind-label"
import { Chip } from "@/components/chip"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { promisePath } from "@/lib/address"
import { inApp } from "@/lib/in-app"
import { VERDICTS, newSources, verdictOf } from "@/lib/overview"
import { download, promisesCsv } from "@/lib/reuse"
import { confirmed, rowCleanTitle } from "@/lib/rows"

type ListProps = {
  rows: WorkspaceRow[]
  /** What the list is narrowed to, in words; empty when it shows everything. */
  narrowedTo: string
  /** The day "What changed since" counts from, when one is chosen. */
  since: string
  onShowAll: () => void
  onOpen: (row: WorkspaceRow) => void
}

/** The list the numbers narrow, titled with what it is narrowed to. */
export function CommitmentList({ rows, narrowedTo, since, onShowAll, onOpen }: ListProps) {
  const topics = useMeta().data?.topics ?? []
  const save = async () => download("promises.csv", await promisesCsv(rows, topics), "text/csv;charset=utf-8")
  return (
    <Card aria-labelledby="ov-list" className="gap-3 @5xl:sticky @5xl:top-5 @5xl:h-full @5xl:max-h-[calc(100svh-12rem)] @5xl:compact:max-h-[calc(100svh-2.5rem)] print:static! print:h-auto! print:max-h-none!">
      <CardTitle
        id="ov-list"
        icon={ListChecksIcon}
        aside={
          <span className="flex gap-1 print:hidden">
            {narrowedTo !== "" && (
              <Button size="sm" variant="ghost" onClick={onShowAll}>
                <XIcon data-icon="inline-start" />
                Show all
              </Button>
            )}
            {rows.length > 0 && (
              <Button size="sm" variant="ghost" title="Download this list as a CSV table" onClick={() => void save()}>
                <DownloadIcon data-icon="inline-start" />
                CSV
              </Button>
            )}
          </span>
        }
      >
        {narrowedTo || "Every tracked commitment"}{" "}
        <span className="tabular-nums text-muted-foreground">{rows.length}</span>
      </CardTitle>
      {/* the filters sit above the list: say what a change left in it */}
      <p role="status" className="sr-only">{rows.length} {rows.length === 1 ? "commitment" : "commitments"} listed</p>
      <Commitments rows={rows} since={since} onOpen={onOpen} />
    </Card>
  )
}

/** The tracked commitments, each with what the record says about it and a link to its own page. */
function Commitments({ rows, since, onOpen }: Pick<ListProps, "rows" | "since" | "onOpen">) {
  if (!rows.length) return <p className="text-muted-foreground">None.</p>
  return (
    <Table containerClassName="scroll-fade min-h-0 [--scroll-fade-size:1.25rem] print:mask-none print:overflow-visible">
      <TableCaption className="sr-only">Tracked commitments and what the record says about each</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Commitment</TableHead>
          <TableHead scope="col" className="max-md:hidden">Type</TableHead>
          <TableHead scope="col" className="max-md:hidden">The record</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => <CommitmentLine key={row.id} row={row} since={since} onOpen={onOpen} />)}
      </TableBody>
    </Table>
  )
}

/** One commitment: its title, what the record says about it and, on a wide screen, its type. */
function CommitmentLine({ row, since, onOpen }: { row: WorkspaceRow } & Pick<ListProps, "since" | "onOpen">) {
  const verdict = VERDICTS.find((v) => v.key === verdictOf(row))!
  const record = (
    <span className="flex flex-wrap gap-1.5">
      <Chip tone={verdict.tone} title={verdict.hint}>
        <verdict.icon aria-hidden="true" />
        {verdict.label}
      </Chip>
      <DeadlineBadge row={row} />
    </span>
  )
  return (
    <TableRow>
      <TableHead scope="row" className="h-auto py-2 font-normal whitespace-normal text-foreground">
        <a
          href={promisePath(row.id)}
          onClick={inApp(() => onOpen(row))}
          className="relative inline-block rounded-sm py-0.5 underline pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2 decoration-foreground/30 underline-offset-4 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <SourceText>{rowCleanTitle(row, confirmed(row))}</SourceText>
        </a>
        {row.evidence > 0 && (
          <span className="text-muted-foreground block">
            {row.evidence} confirmed {row.evidence === 1 ? "source" : "sources"}
            {since && `, ${newSources(row, since)} new`}
          </span>
        )}
        {/* a phone has no room for a second column */}
        <span className="mt-1 block md:hidden">{record}</span>
      </TableHead>
      <TableCell className="text-muted-foreground max-md:hidden"><KindLabel kind={row.kind} /></TableCell>
      <TableCell className="max-md:hidden">{record}</TableCell>
    </TableRow>
  )
}
