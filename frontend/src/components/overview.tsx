import { useMemo } from "react"
import {
  ArrowRightIcon,
  CalendarClockIcon,
  ChartNoAxesColumnIcon,
  HistoryIcon,
  LandmarkIcon,
  ListChecksIcon,
  RouteIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react"
import { useSearchParams } from "react-router"

import type { WorkspaceRow } from "@/api/client"
import { useWorkspace } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { DeadlineBadge } from "@/components/deadline-badge"
import { Explained, InfoTip } from "@/components/info-tip"
import { KindLabel } from "@/components/kind-label"
import { TONE_INK, ToneBadge } from "@/components/tone-badge"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { commitmentPath, inApp } from "@/lib/in-app"
import { day, type Tone } from "@/lib/labels"
import {
  DEADLINES,
  VERDICTS,
  asDay,
  newSources,
  percent,
  summarise,
  verdictOf,
  type Overview as Summary,
  type Verdict,
} from "@/lib/overview"
import { confirmed, inStrategyOrder, rowCleanTitle } from "@/lib/rows"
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
  const rows = useMemo(() => inStrategyOrder(ws.data?.rows ?? []), [ws.data])
  const summary = useMemo(() => summarise(rows), [rows])
  const tracked = useMemo(() => rows.filter((r) => !r.heading && verdictOf(r) !== null), [rows])

  // what the list is narrowed to lives in the address: it can be shared, and Back returns to it
  const [params, setParams] = useSearchParams()
  const only = VERDICTS.find((v) => v.key === params.get("record"))
  const due = DEADLINES.find((d) => d.key === params.get("due"))
  const since = asDay(params.get("since"))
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

  if (ws.isError) return <Card className="m-5"><p role="alert" className="text-destructive">Could not load the overview: {(ws.error as Error).message}</p></Card>
  if (!ws.data) return <Card className="m-5"><p role="status" data-tour-pending="" className="text-muted-foreground">Loading…</p></Card>

  return (
    <div className="@container flex min-h-full flex-col gap-5 p-3 md:p-5">
      <Card className="flex-row flex-wrap items-center justify-between gap-x-8">
        <div className="flex min-w-0 flex-col gap-2">
          <h2 id="overview-title" tabIndex={-1} className="text-2xl font-semibold tracking-tight text-balance outline-none md:text-3xl">
            Is the strategy being delivered?
          </h2>
          <p className="type-secondary flex items-center gap-1.5">
            <LandmarkIcon className="size-4 shrink-0" aria-hidden="true" />
            Every promise, checked against official sources
            <InfoTip about="How this is checked">
              Each promise is read from the strategy, then compared with what the municipality and its partners publish. A
              person confirms every promise and every piece of evidence: nothing here is a guess.
            </InfoTip>
          </p>
        </div>
        {summary.confirmed > 0 && <Headline summary={summary} />}
      </Card>

      {summary.confirmed === 0 ? (
        <NothingConfirmed read={summary.read} onReview={onReview} />
      ) : (
        // side by side, the numbers set the height and the list scrolls beside them, so what a
        // number narrows the list to is seen at once
        <div className="grid flex-1 gap-5 @5xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="@container flex min-w-0 flex-col gap-5">
            <Funnel summary={summary} />

            <Card aria-labelledby="ov-split">
              <CardTitle
                id="ov-split"
                icon={ChartNoAxesColumnIcon}
                aside={<p className="type-secondary">{summary.tracked} tracked</p>}
                info={
                  <InfoTip about="What is counted">
                    Confirmed commitments with an action to look for.
                    {summary.untrackable > 0 && ` ${summary.untrackable} more are left out: goals, indicators and headings, which name no action.`}
                  </InfoTip>
                }
              >
                What the sources say
              </CardTitle>
              <Split summary={summary} only={only?.key ?? null} onOnly={(v) => narrow("record", v)} />
            </Card>

            <div data-tour="dates" className="grid flex-1 gap-5 rounded-xl @xl:grid-cols-2 print:hidden">
              <Deadlines rows={tracked} due={due?.key ?? null} onDue={(v) => narrow("due", v)} />
              <Changes rows={tracked} since={since} onSince={(v) => narrow("since", v)} />
            </div>
          </div>

          <div className="relative min-w-0">
            {/* never taller than the window, and in view while the numbers scroll past it */}
            <div className="@5xl:absolute @5xl:inset-0 print:static!">
              <Card aria-labelledby="ov-list" className="gap-3 @5xl:sticky @5xl:top-5 @5xl:h-full @5xl:max-h-[calc(100svh-12rem)] @5xl:compact:max-h-[calc(100svh-2.5rem)] print:static! print:h-auto! print:max-h-none!">
                <CardTitle
                  id="ov-list"
                  icon={ListChecksIcon}
                  aside={
                    narrowedTo.length > 0 && (
                      <Button size="sm" variant="ghost" className="print:hidden" onClick={showAll}>
                        <XIcon data-icon="inline-start" />
                        Show all
                      </Button>
                    )
                  }
                >
                  {narrowedTo.length ? narrowedTo.join(" · ") : "Every tracked commitment"}{" "}
                  <span className="type-num text-muted-foreground">{listed.length}</span>
                </CardTitle>
                {/* the filters sit above the list: say what a change left in it */}
                <p role="status" className="sr-only">{listed.length} {listed.length === 1 ? "commitment" : "commitments"} listed</p>
                <Commitments rows={listed} since={since} onOpen={onOpen} />
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** The one number the page leads with: how many tracked commitments the record shows moving. */
function Headline({ summary }: { summary: Summary }) {
  return (
    <div className="flex items-center gap-4">
      <p className="text-5xl font-semibold tracking-tight">
        {summary.evidenced}
        <span className="text-2xl font-medium text-muted-foreground"> of {summary.tracked}</span>
      </p>
      <p className="type-secondary flex items-center gap-1.5">
        show progress
        <InfoTip about="Show progress">
          Tracked commitments with a confirmed source that shows them planned, funded, under way or done. A confirmed source can also be about a commitment without showing progress.
        </InfoTip>
      </p>
    </div>
  )
}

/** From what the strategy promises to what the record shows, each step a share of the promises read. */
function Funnel({ summary }: { summary: Summary }) {
  const steps = [
    { label: "Read from the strategy", hint: "Possible promises found in the strategy's text", value: summary.read },
    { label: "Confirmed as commitments", hint: "A person checked each against the page it came from", value: summary.confirmed },
    { label: "Searched in full", hint: "The official sources were searched for every part of it", value: summary.searched },
    { label: "With evidence of progress", hint: "A person confirmed a source showing it planned, funded, under way or done", value: summary.evidenced },
  ]
  return (
    <Card data-tour="funnel">
      <CardTitle icon={RouteIcon}>From promise to proof</CardTitle>
      {/* one grid for all steps, so every bar has the same length to be compared on */}
      <ul className="grid grid-cols-[minmax(0,1fr)_max-content] gap-x-4 gap-y-3 @md:grid-cols-[12rem_minmax(0,1fr)_max-content]">
        {steps.map((s) => (
          <li key={s.label} className="col-span-full grid grid-cols-subgrid items-center gap-y-1">
            <span className="type-body">{s.label}</span>
            <Explained
              about={s.label}
              info={`${s.value.toLocaleString()} of ${summary.read.toLocaleString()}. ${s.hint}.`}
              aria-label={`About: ${s.label}`}
              className="group col-span-2 row-start-2 flex h-6 items-center rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none @md:col-span-1 @md:row-start-1 @md:col-start-2"
            >
              <span className="keep-color h-2 w-full overflow-hidden rounded-full bg-brand/15 ring-foreground/25 transition-shadow group-hover:ring-2 group-aria-expanded:ring-2">
                <span
                  className="keep-color block h-full rounded-full bg-brand"
                  style={{ width: summary.read ? `${(s.value / summary.read) * 100}%` : "0%" }}
                />
              </span>
            </Explained>
            <span className="type-body type-num text-right">
              {s.value.toLocaleString()} <span className="text-muted-foreground">· {percent(s.value, summary.read)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/**
 * One whole split into its parts: a thin bar, and beside it the list that names each part with
 * its count (the list is the bar's table view; each row narrows the list below to its part).
 */
function Split({ summary, only, onOnly }: { summary: Summary; only: Verdict | null; onOnly: (v: Verdict | null) => void }) {
  const parts = VERDICTS.filter((v) => summary.counts[v.key] > 0)
  return (
    <div className="flex flex-col gap-4 rounded-lg" data-tour="split">
      {/* each part answers for itself; its count stands in the list too, so nothing is only on hover */}
      <div role="group" aria-label="What the sources say, as parts of a whole" className="flex gap-0.5">
        {parts.map((p) => (
          <Explained
            key={p.key}
            about={p.label}
            info={`${summary.counts[p.key]} of ${summary.tracked} commitments (${percent(summary.counts[p.key], summary.tracked)}). ${p.hint}.`}
            aria-label={`${p.label}: ${summary.counts[p.key]}`}
            className="group flex h-6 items-center rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            style={{ flexGrow: summary.counts[p.key], flexBasis: 0, minWidth: "1.5rem" }}
          >
            <span className={cn("keep-color h-2 w-full rounded-full ring-foreground/25 transition-shadow group-hover:ring-2 group-aria-expanded:ring-2", BAR[p.key])} />
          </Explained>
        ))}
      </div>
      <ul className="grid gap-1 @2xl:grid-cols-2">
        {VERDICTS.map((v) => {
          const n = summary.counts[v.key]
          const active = only === v.key
          return (
            <li key={v.key}>
              <Pick
                icon={v.icon}
                tone={v.tone}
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
  icon: LucideIcon
  tone: Tone
  label: string
  hint: string
  active: boolean
  disabled: boolean
  onPick: () => void
  /** Its count, at the end of the line. */
  children: React.ReactNode
}

/** A line that narrows the list below to what it counts; pressed again, it lets go. */
function Pick({ icon: Icon, tone, label, hint, active, disabled, onPick, children }: PickProps) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        disabled={disabled}
        aria-pressed={active}
        onClick={onPick}
        className="grid w-full grid-cols-[max-content_minmax(0,1fr)_max-content] items-center gap-x-3 rounded-md px-2 py-1.5 text-left pointer-coarse:min-h-11 transition-colors hover:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 aria-pressed:bg-foreground/8"
      >
        <Icon aria-hidden="true" className={cn("size-4", TONE_INK[tone])} />
        <span className="type-body font-medium">{label}</span>
        <span className="type-body type-num">{children}</span>
      </button>
      <InfoTip about={label}>{hint}.</InfoTip>
    </div>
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
    <Card aria-labelledby="ov-due">
      <CardTitle
        id="ov-due"
        icon={CalendarClockIcon}
        info={
          <InfoTip about="Where the years come from">
            From the strategy's own wording. When a promise names several years, the last one counts.
            {undated > 0 && ` For ${undated} of ${rows.length}, no year was found.`}
          </InfoTip>
        }
      >
        Deadlines
      </CardTitle>
      <ul className="flex flex-col gap-1">
        {DEADLINES.map((d) => {
          const n = rows.filter((r) => r.deadline === d.key).length
          return (
            <li key={d.key}>
              <Pick icon={d.icon} tone={d.tone} label={d.label} hint={d.hint} disabled={n === 0} active={due === d.key} onPick={() => onDue(due === d.key ? null : d.key)}>
                {n}
              </Pick>
            </li>
          )
        })}
      </ul>
    </Card>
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
    <Card aria-labelledby="ov-since">
      <CardTitle
        id="ov-since"
        icon={HistoryIcon}
        info={
          <InfoTip about="What counts as a change">
            Evidence a person confirmed on or after the day you pick. Sources confirmed before dates were kept are never
            counted.
          </InfoTip>
        }
      >
        What changed since
      </CardTitle>
      <Field>
        <FieldLabel htmlFor="ov-since-day">Evidence confirmed on or after</FieldLabel>
        <div className="flex items-center gap-2">
          <Input id="ov-since-day" type="date" data-empty={since ? undefined : ""} className="max-w-44" value={since} onChange={(e) => onSince(e.target.value || null)} />
          {since && (
            <Button size="sm" variant="ghost" onClick={() => onSince(null)}>
              <XIcon data-icon="inline-start" />
              Clear
            </Button>
          )}
        </div>
        <FieldDescription>
          {!since
            ? "No day picked"
            : gained.length === 0
              ? "No commitment gained evidence since then."
              : `${gained.length} ${gained.length === 1 ? "commitment" : "commitments"} gained ${sources} confirmed ${sources === 1 ? "source" : "sources"}.`}
        </FieldDescription>
      </Field>
      {since && undated > 0 && (
        <p className="type-secondary">
          {undated} more {undated === 1 ? "source has" : "sources have"} no confirmation date
        </p>
      )}
    </Card>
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
        {rows.map((row) => {
          const verdict = VERDICTS.find((v) => v.key === verdictOf(row))!
          const record = (
            <span className="flex flex-wrap gap-1.5">
              <ToneBadge tone={verdict.tone} title={verdict.hint}>
                <verdict.icon aria-hidden="true" />
                {verdict.label}
              </ToneBadge>
              <DeadlineBadge row={row} />
            </span>
          )
          return (
            <TableRow key={row.id}>
              <TableHead scope="row" className="h-auto py-2 font-normal whitespace-normal text-foreground">
                <a
                  href={commitmentPath(row.id)}
                  onClick={inApp(() => onOpen(row))}
                  className="type-body relative inline-block rounded-sm py-0.5 underline pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-2 decoration-foreground/30 underline-offset-4 hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <SourceText>{rowCleanTitle(row, confirmed(row))}</SourceText>
                </a>
                {row.evidence > 0 && (
                  <span className="type-secondary block">
                    {row.evidence} confirmed {row.evidence === 1 ? "source" : "sources"}
                    {since && `, ${newSources(row, since)} new`}
                  </span>
                )}
                {/* a phone has no room for a second column */}
                <span className="mt-1 block md:hidden">{record}</span>
              </TableHead>
              <TableCell className="type-secondary max-md:hidden"><KindLabel kind={row.kind} /></TableCell>
              <TableCell className="max-md:hidden">{record}</TableCell>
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
    <Card className="items-start gap-3">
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
    </Card>
  )
}
