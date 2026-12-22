import { useMemo } from "react"
import { ArrowRightIcon, ListChecksIcon, XIcon } from "lucide-react"
import { useSearchParams } from "react-router"

import type { WorkspaceRow } from "@/api/client"
import { useWorkspace } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { DeadlineBadge } from "@/components/deadline-badge"
import { TONE_DOT, ToneBadge, ToneDot } from "@/components/tone-badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { commitmentPath, inApp } from "@/lib/in-app"
import { KIND_LABEL, day } from "@/lib/labels"
import {
  DEADLINES,
  VERDICTS,
  newSources,
  percent,
  summarise,
  verdictOf,
  type Overview as Summary,
  type Verdict,
} from "@/lib/overview"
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
  /** Open a commitment's own page. */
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
  const tracked = useMemo(() => rows.filter((r) => !r.heading && verdictOf(r) !== null), [rows])

  // what the list is narrowed to lives in the address: it can be shared, and Back returns to it
  const [params, setParams] = useSearchParams()
  const only = VERDICTS.find((v) => v.key === params.get("record"))
  const due = DEADLINES.find((d) => d.key === params.get("due"))
  const sinceParam = params.get("since") ?? ""
  const since = Number.isNaN(Date.parse(sinceParam)) ? "" : sinceParam
  const narrow = (key: "record" | "due" | "since", value: string | null) =>
    setParams((p) => {
      if (value) p.set(key, value)
      else p.delete(key)
      return p
    }, { replace: true })
  const showAll = () =>
    setParams((p) => {
      for (const key of ["record", "due", "since"]) p.delete(key)
      return p
    }, { replace: true })
  const listed = tracked.filter(
    (r) => (!only || verdictOf(r) === only.key) && (!due || r.deadline === due.key) && (!since || newSources(r, since) > 0),
  )
  // what is due is read by when it is due
  if (due) listed.sort((a, b) => a.deadline_year! - b.deadline_year!)
  const narrowedTo = [only?.label, due?.label, since && `New evidence since ${day(since)}`].filter(Boolean)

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
            <Split summary={summary} only={only?.key ?? null} onOnly={(v) => narrow("record", v)} />
            {summary.untrackable > 0 && (
              <p className="type-secondary">
                {summary.untrackable} more {summary.untrackable === 1 ? "is a goal, an indicator or a heading" : "are goals, indicators or headings"}:
                confirmed, but there is no action to look for.
              </p>
            )}
          </section>

          <div className="enter grid items-start gap-6 @3xl:grid-cols-2 print:hidden" style={{ "--i": 3 } as React.CSSProperties}>
            <Deadlines rows={tracked} due={due?.key ?? null} onDue={(v) => narrow("due", v)} />
            <Changes rows={tracked} since={since} onSince={(v) => narrow("since", v)} />
          </div>

          <section aria-labelledby="ov-list" className="enter flex flex-col gap-3" style={{ "--i": 4 } as React.CSSProperties}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 id="ov-list" className="type-title">
                {narrowedTo.length ? narrowedTo.join(" · ") : "Every tracked commitment"}{" "}
                <span className="type-num text-muted-foreground">{listed.length}</span>
              </h3>
              {narrowedTo.length > 0 && (
                <Button size="sm" variant="ghost" className="print:hidden" onClick={showAll}>
                  Show all
                </Button>
              )}
            </div>
            {/* the filters sit above the list: say what a change left in it */}
            <p role="status" className="sr-only">{listed.length} {listed.length === 1 ? "commitment" : "commitments"} listed</p>
            <Commitments rows={listed} since={since} onOpen={onOpen} />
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
              <Pick
                dot={BAR[v.key]}
                label={v.label}
                hint={v.hint}
                disabled={n === 0}
                active={active}
                onPick={() => onOnly(active ? null : v.key)}
              >
                {n} <span className="text-muted-foreground">· {percent(n, summary.tracked)}</span>
              </Pick>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

type PickProps = {
  /** The colour it goes by, as a background class. */
  dot: string
  label: string
  hint: string
  active: boolean
  disabled: boolean
  onPick: () => void
  /** Its count, at the end of the line. */
  children: React.ReactNode
}

/** A line that narrows the list below to what it counts; pressed again, it lets go. */
function Pick({ dot, label, hint, active, disabled, onPick, children }: PickProps) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={active}
      onClick={onPick}
      className="grid w-full grid-cols-[max-content_minmax(0,1fr)_max-content] items-start gap-x-3 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 aria-pressed:bg-foreground/8"
    >
      <span aria-hidden="true" className={cn("keep-color mt-1.5 size-2.5 rounded-full", dot)} />
      <span className="flex flex-col">
        <span className="type-body font-medium">{label}</span>
        <span className="type-secondary">{hint}</span>
      </span>
      <span className="type-body type-num">{children}</span>
    </button>
  )
}

type DeadlinesProps = {
  rows: WorkspaceRow[]
  due: string | null
  onDue: (key: string | null) => void
}

/** What was promised by a year that is over, or nearly: the API decides which is which. */
function Deadlines({ rows, due, onDue }: DeadlinesProps) {
  const undated = rows.filter((r) => !r.deadline_year).length
  return (
    <section aria-labelledby="ov-due" className="layer-surface flex flex-col gap-4 p-5">
      <h3 id="ov-due" className="type-title">Deadlines</h3>
      <ul className="flex flex-col gap-1">
        {DEADLINES.map((d) => {
          const n = rows.filter((r) => r.deadline === d.key).length
          return (
            <li key={d.key}>
              <Pick dot={TONE_DOT[d.tone]} label={d.label} hint={d.hint} disabled={n === 0} active={due === d.key} onPick={() => onDue(due === d.key ? null : d.key)}>
                {n}
              </Pick>
            </li>
          )
        })}
      </ul>
      {undated > 0 && (
        <p className="type-secondary">
          For {undated} more, no year was found in the strategy's wording.
        </p>
      )}
    </section>
  )
}

type ChangesProps = {
  rows: WorkspaceRow[]
  /** A day ("2026-12-01"), or nothing. */
  since: string
  onSince: (day: string | null) => void
}

/** What changed since a reader last looked: the commitments that gained confirmed evidence. */
function Changes({ rows, since, onSince }: ChangesProps) {
  const gained = since ? rows.map((r) => newSources(r, since)).filter((n) => n > 0) : []
  const sources = gained.reduce((sum, n) => sum + n, 0)
  // confirmed before the date was kept: neither new nor old can be claimed for them
  const undated = rows.flatMap((r) => r.trail.flatMap((t) => t.confirmed_at)).filter((at) => at === null).length
  return (
    <section aria-labelledby="ov-since" className="layer-surface flex flex-col gap-4 p-5">
      <h3 id="ov-since" className="type-title">What changed since</h3>
      <Field>
        <FieldLabel htmlFor="ov-since-day">Evidence confirmed on or after</FieldLabel>
        <div className="flex items-center gap-2">
          <Input id="ov-since-day" type="date" className="max-w-44" value={since} onChange={(e) => onSince(e.target.value || null)} />
          {since && (
            <Button size="sm" variant="ghost" onClick={() => onSince(null)}>
              <XIcon data-icon="inline-start" />
              Clear
            </Button>
          )}
        </div>
        <FieldDescription>
          {!since
            ? "Pick a day to list the commitments that gained evidence."
            : gained.length === 0
              ? "No commitment gained evidence since then."
              : `${gained.length} ${gained.length === 1 ? "commitment" : "commitments"} gained ${sources} confirmed ${sources === 1 ? "source" : "sources"}.`}
        </FieldDescription>
      </Field>
      {since && undated > 0 && (
        <p className="type-secondary">
          {undated} confirmed {undated === 1 ? "source has" : "sources have"} no confirmation date on record, so{" "}
          {undated === 1 ? "it isn't" : "they aren't"} counted here.
        </p>
      )}
    </section>
  )
}

type CommitmentsProps = {
  rows: WorkspaceRow[]
  /** The day "What changed since" counts from, when one is chosen. */
  since: string
  onOpen: (row: WorkspaceRow) => void
}

/** The tracked commitments, each with what the record says about it and a link to its own page. */
function Commitments({ rows, since, onOpen }: CommitmentsProps) {
  if (!rows.length) return <p className="type-secondary">None.</p>
  return (
    <Table>
      <TableCaption className="sr-only">Tracked commitments and what the record says about each</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Commitment</TableHead>
          <TableHead scope="col" className="max-md:hidden">Type</TableHead>
          <TableHead scope="col">The record</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const verdict = VERDICTS.find((v) => v.key === verdictOf(row))!
          return (
            <TableRow key={row.id}>
              <TableHead scope="row" className="h-auto py-2 font-normal whitespace-normal text-foreground">
                <a
                  href={commitmentPath(row.id)}
                  onClick={inApp(() => onOpen(row))}
                  className="type-body inline-block rounded-sm py-0.5 underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <SourceText>{rowCleanTitle(row)}</SourceText>
                </a>
                {row.evidence > 0 && (
                  <span className="type-secondary block">
                    {row.evidence} confirmed {row.evidence === 1 ? "source" : "sources"}
                    {since && `, ${newSources(row, since)} new`}
                  </span>
                )}
              </TableHead>
              <TableCell className="type-secondary max-md:hidden">{KIND_LABEL[row.kind] ?? row.kind}</TableCell>
              <TableCell>
                <span className="flex flex-wrap gap-1.5">
                  <ToneBadge tone={verdict.tone} title={verdict.hint}>
                    <ToneDot tone={verdict.tone} />
                    {verdict.label}
                  </ToneBadge>
                  <DeadlineBadge row={row} />
                </span>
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
