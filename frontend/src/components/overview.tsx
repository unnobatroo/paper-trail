import { useMemo, useState } from "react"
import { ArrowRightIcon, ListChecksIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { useWorkspace } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { ToneBadge, ToneDot } from "@/components/tone-badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { KIND_LABEL } from "@/lib/labels"
import { VERDICTS, percent, summarise, verdictOf, type Overview as Summary, type Verdict } from "@/lib/overview"
import { firstPage, rowCleanTitle } from "@/lib/rows"
import { cn } from "@/lib/utils"

/** The bar's colour per verdict: the signal colours, one lightness in dark mode (index.css, --bar-*). */
const BAR: Record<Verdict, string> = {
  done: "bg-(--bar-green)",
  progress: "bg-(--bar-blue)",
  gap: "bg-(--bar-amber)",
  review: "bg-(--bar-purple)",
  unsearched: "bg-(--bar-grey)",
}

type Props = {
  /** Open a commitment where it can be worked on. */
  onOpen: (row: WorkspaceRow) => void
  /** Go to the review, to its first stage with something waiting. */
  onReview: () => void
}

/**
 * The policymaker's page: how far the strategy has been checked, and what the official record
 * says about each commitment. Only what a person confirmed counts; suggestions show as open work.
 */
export function Overview({ onOpen, onReview }: Props) {
  const ws = useWorkspace({ stage: "all", type: "all", q: "", headings: false })
  const rows = useMemo(() => [...(ws.data?.rows ?? [])].sort((a, b) => firstPage(a) - firstPage(b) || a.id - b.id), [ws.data])
  const summary = useMemo(() => summarise(rows), [rows])
  const [only, setOnly] = useState<Verdict | null>(null)
  const listed = useMemo(
    () => rows.filter((r) => !r.heading && verdictOf(r) !== null && (only === null || verdictOf(r) === only)),
    [rows, only],
  )

  if (ws.isError) return <p role="alert" className="p-6 text-destructive">Could not load the overview: {(ws.error as Error).message}</p>
  if (!ws.data) return <p role="status" data-tour-pending="" className="p-6 text-muted-foreground">Loading…</p>

  return (
    <div className="@container mx-auto flex max-w-7xl flex-col gap-8 p-5 md:p-8">
      <header className="enter flex flex-col gap-2" style={{ "--i": 0 } as React.CSSProperties}>
        <h2 id="overview-title" tabIndex={-1} className="text-2xl font-semibold tracking-tight text-balance outline-none md:text-3xl">
          Is the strategy being delivered?
        </h2>
        <p className="type-secondary max-w-prose text-pretty">
          Every promise read from the strategy, checked against what the municipality and its partners publish. A
          person confirms each promise and each piece of evidence: nothing here is a guess.
        </p>
      </header>

      {summary.confirmed === 0 ? (
        <NothingConfirmed read={summary.read} onReview={onReview} />
      ) : (
        <>
          <section aria-labelledby="ov-headline" className="enter grid gap-6 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" style={{ "--i": 1 } as React.CSSProperties}>
            <Headline summary={summary} />
            <Funnel summary={summary} />
          </section>

          <section aria-labelledby="ov-split" className="enter layer-surface flex flex-col gap-4 p-5" style={{ "--i": 2 } as React.CSSProperties}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="ov-split" className="type-title">What the sources say</h3>
              <p className="type-secondary">
                {summary.tracked} {summary.tracked === 1 ? "commitment" : "commitments"} with something to look for
              </p>
            </div>
            <Split summary={summary} only={only} onOnly={setOnly} />
            {summary.untrackable > 0 && (
              <p className="type-secondary">
                {summary.untrackable} more {summary.untrackable === 1 ? "is a goal, an indicator or a heading" : "are goals, indicators or headings"}:
                confirmed, but there is no action to look for.
              </p>
            )}
          </section>

          <section aria-labelledby="ov-list" className="enter flex flex-col gap-3" style={{ "--i": 3 } as React.CSSProperties}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="ov-list" className="type-title">
                {only ? VERDICTS.find((v) => v.key === only)!.label : "Every tracked commitment"}{" "}
                <span className="type-num text-muted-foreground">{listed.length}</span>
              </h3>
              {only && (
                <Button size="sm" variant="ghost" onClick={() => setOnly(null)}>
                  Show all
                </Button>
              )}
            </div>
            <Commitments rows={listed} onOpen={onOpen} />
          </section>
        </>
      )}
    </div>
  )
}

/** The one number the page leads with: how many tracked commitments have confirmed evidence. */
function Headline({ summary }: { summary: Summary }) {
  return (
    <div className="layer-surface flex flex-col gap-2 p-5">
      <h3 id="ov-headline" className="type-label">Commitments with a paper trail</h3>
      <p className="text-6xl font-semibold tracking-tight">
        {summary.evidenced}
        <span className="text-2xl font-medium text-muted-foreground"> of {summary.tracked}</span>
      </p>
      <p className="type-secondary max-w-sm text-pretty">
        tracked commitments have evidence, confirmed by a person, that they are planned, funded, under way or done.
      </p>
    </div>
  )
}

/** From what the strategy promises to what the record shows, each step a share of the promises read. */
function Funnel({ summary }: { summary: Summary }) {
  const steps = [
    { label: "Read from the strategy", value: summary.read },
    { label: "Confirmed as commitments", value: summary.confirmed },
    { label: "Searched in full", value: summary.searched },
    { label: "With confirmed evidence", value: summary.evidenced },
  ]
  return (
    <div className="layer-surface p-5" data-tour="funnel">
      <h3 className="type-label mb-3">From promise to proof</h3>
      {/* one grid for all steps, so every bar has the same length to be compared on */}
      <ul className="grid grid-cols-[minmax(0,1fr)_max-content] gap-x-4 gap-y-3 @md:grid-cols-[12rem_minmax(0,1fr)_max-content]">
        {steps.map((s) => (
          <li key={s.label} className="col-span-full grid grid-cols-subgrid items-center gap-y-1">
            <span className="type-body">{s.label}</span>
            <span className="keep-color col-span-2 row-start-2 h-2 overflow-hidden rounded-full bg-brand/15 @md:col-span-1 @md:row-start-1 @md:col-start-2">
              <span
                className="keep-color meter-fill block h-full rounded-full bg-brand"
                style={{ width: summary.read ? `${(s.value / summary.read) * 100}%` : "0%" }}
              />
            </span>
            <span className="type-body type-num text-right">
              {s.value.toLocaleString()} <span className="text-muted-foreground">· {percent(s.value, summary.read)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * One whole split into its parts: a thin bar, and beside it the list that names each part with
 * its count (the list is the bar's table view; each row narrows the list below to its part).
 */
function Split({ summary, only, onOnly }: { summary: Summary; only: Verdict | null; onOnly: (v: Verdict | null) => void }) {
  const parts = VERDICTS.filter((v) => summary.counts[v.key] > 0)
  const label = parts.map((p) => `${p.label} ${summary.counts[p.key]}`).join(", ")
  return (
    <div className="flex flex-col gap-4" data-tour="split">
      <div role="img" aria-label={`What the sources say: ${label}`} className="flex h-2 gap-0.5">
        {parts.map((p) => (
          <Tooltip key={p.key}>
            <TooltipTrigger
              render={<span />}
              className={cn("keep-color bar-grow h-full rounded-full first:rounded-l-full", BAR[p.key])}
              style={{ flexGrow: summary.counts[p.key], flexBasis: 0, minWidth: "0.5rem" }}
            />
            <TooltipContent>
              {p.label}: {summary.counts[p.key]} ({percent(summary.counts[p.key], summary.tracked)})
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
      <ul className="grid gap-1 @2xl:grid-cols-2">
        {VERDICTS.map((v) => {
          const n = summary.counts[v.key]
          const active = only === v.key
          return (
            <li key={v.key}>
              <button
                type="button"
                disabled={n === 0}
                aria-pressed={active}
                onClick={() => onOnly(active ? null : v.key)}
                className="grid w-full grid-cols-[max-content_minmax(0,1fr)_max-content] items-start gap-x-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 aria-pressed:bg-foreground/8"
              >
                <span aria-hidden="true" className={cn("keep-color mt-1.5 size-2.5 rounded-full", BAR[v.key])} />
                <span className="flex flex-col">
                  <span className="type-body font-medium">{v.label}</span>
                  <span className="type-secondary">{v.hint}</span>
                </span>
                <span className="type-body type-num">
                  {n} <span className="text-muted-foreground">· {percent(n, summary.tracked)}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** The tracked commitments in the strategy's order, each with what the record says about it. */
function Commitments({ rows, onOpen }: { rows: WorkspaceRow[]; onOpen: (row: WorkspaceRow) => void }) {
  if (!rows.length) return <p className="type-secondary">None.</p>
  return (
    <Table>
      <TableCaption className="sr-only">Tracked commitments and what the record says about each</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Commitment</TableHead>
          <TableHead scope="col" className="max-md:hidden">Type</TableHead>
          <TableHead scope="col">The record</TableHead>
          <TableHead scope="col" className="text-right print:hidden">
            <span className="sr-only">Open</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const verdict = VERDICTS.find((v) => v.key === verdictOf(row))!
          return (
            <TableRow key={row.id}>
              <TableHead scope="row" className="h-auto py-2 font-normal whitespace-normal text-foreground">
                <SourceText className="type-body">{rowCleanTitle(row)}</SourceText>
                {row.evidence > 0 && (
                  <span className="type-secondary block">
                    {row.evidence} confirmed {row.evidence === 1 ? "source" : "sources"}
                  </span>
                )}
              </TableHead>
              <TableCell className="type-secondary max-md:hidden">{KIND_LABEL[row.kind] ?? row.kind}</TableCell>
              <TableCell>
                <ToneBadge tone={verdict.tone} title={verdict.hint}>
                  <ToneDot tone={verdict.tone} />
                  {verdict.label}
                </ToneBadge>
              </TableCell>
              <TableCell className="text-right print:hidden">
                <Button size="sm" variant="ghost" onClick={() => onOpen(row)}>
                  Open
                  <ArrowRightIcon data-icon="inline-end" />
                  <SourceText className="sr-only">{rowCleanTitle(row)}</SourceText>
                </Button>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

/** Before anything is confirmed there is nothing to report, and the page says why. */
function NothingConfirmed({ read, onReview }: { read: number; onReview: () => void }) {
  return (
    <section className="enter layer-surface flex flex-col items-start gap-3 p-6" style={{ "--i": 1 } as React.CSSProperties}>
      <ListChecksIcon className="size-6 text-brand-ink" aria-hidden="true" />
      <h3 className="type-title">Nothing confirmed yet</h3>
      <p className="type-body max-w-prose text-pretty">
        {read.toLocaleString()} possible promises were read from the strategy. Each becomes a tracked commitment once a
        reviewer checks it against the page it came from; only then is its evidence searched and reported here.
      </p>
      <Button onClick={onReview}>
        Start reviewing
        <ArrowRightIcon data-icon="inline-end" />
      </Button>
    </section>
  )
}
