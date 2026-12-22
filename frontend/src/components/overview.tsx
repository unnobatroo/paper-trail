import { useMemo } from "react"
import { ArrowRightIcon, LandmarkIcon, ListChecksIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { useWorkspace } from "@/api/hooks"
import { InfoTip } from "@/components/tips"
import { Changes, Deadlines } from "@/components/overview-dates"
import { Funnel } from "@/components/overview-funnel"
import { CommitmentList } from "@/components/overview-list"
import { Verdicts } from "@/components/overview-verdicts"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useOverviewFilters } from "@/hooks/use-overview-filters"
import { narrowedTo, passes, summarise, verdictOf, type Overview as Summary } from "@/lib/overview"
import { inStrategyOrder } from "@/lib/rows"

type Props = {
  /** The words searched for, empty for none. */
  q: string
  onClearSearch: () => void
  /** Open a commitment's own page. */
  onOpen: (row: WorkspaceRow) => void
  /** Go to the review, to its first stage with something waiting. */
  onReview: () => void
}

/**
 * The policymaker's page: how far the strategy has been checked, and what the official record
 * says about each commitment. Only what a person confirmed counts; suggestions show as open work.
 */
export function Overview({ q, onClearSearch, onOpen, onReview }: Props) {
  const ws = useWorkspace({ stage: "all", type: "all", q: "", headings: false })
  const rows = useMemo(() => inStrategyOrder(ws.data?.rows ?? []), [ws.data])
  const summary = useMemo(() => summarise(rows), [rows])
  const tracked = useMemo(() => rows.filter((r) => !r.heading && verdictOf(r) !== null), [rows])

  const { filter, setVerdict, setDue, setSince, showAll } = useOverviewFilters()
  const { verdict, due, since } = filter
  // the API decides what a search finds; without one this is the same request as above
  const search = useWorkspace({ stage: "all", type: "all", q, headings: false })
  const found = useMemo(() => new Set(search.data?.rows.map((r) => r.id)), [search.data])
  const listed = tracked.filter((r) => found.has(r.id) && passes(r, filter))
  // what is due is read by when it is due
  if (due) listed.sort((a, b) => a.deadline_year! - b.deadline_year!)

  const clear = () => {
    showAll()
    onClearSearch()
  }

  if (ws.isError) return <Card><p role="alert" className="text-destructive">Could not load the overview: {(ws.error as Error).message}</p></Card>
  if (!ws.data) return <Card><p role="status" data-tour-pending="" className="text-muted-foreground">Loading…</p></Card>

  return (
    <div className="@container flex min-h-full flex-col gap-3">
      <Question summary={summary} />

      {summary.confirmed === 0 ? (
        <NothingConfirmed read={summary.read} onReview={onReview} />
      ) : (
        // side by side, the numbers set the height and the list scrolls beside them, so what a
        // number narrows the list to is seen at once
        <div className="grid flex-1 gap-3 @5xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="@container flex min-w-0 flex-col gap-3">
            <Funnel summary={summary} />
            <Verdicts summary={summary} only={verdict?.key ?? null} onOnly={setVerdict} />
            <div data-tour="dates" className="grid flex-1 gap-3 rounded-xl @xl:grid-cols-2 print:hidden">
              <Deadlines rows={tracked} due={due?.key ?? null} onDue={setDue} />
              <Changes rows={tracked} since={since} onSince={setSince} />
            </div>
          </div>

          <div className="relative min-w-0">
            {/* never taller than the window, and in view while the numbers scroll past it */}
            <div className="@5xl:absolute @5xl:inset-0 print:static!">
              <CommitmentList rows={listed} narrowedTo={narrowedTo(filter, q)} since={since} onShowAll={clear} onOpen={onOpen} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

/** What the page answers, and the number that answers it once something is confirmed. */
function Question({ summary }: { summary: Summary }) {
  return (
    <Card className="flex-row flex-wrap items-center justify-between gap-x-8">
      <div className="flex min-w-0 flex-col gap-2">
        <h1 id="overview-title" tabIndex={-1} className="text-2xl font-semibold tracking-tight text-balance outline-none md:text-3xl">
          Is the strategy being delivered?
        </h1>
        <p className="text-muted-foreground flex items-center gap-1.5">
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
      <p className="text-muted-foreground flex items-center gap-1.5">
        show progress
        <InfoTip about="Show progress">
          Tracked commitments with a confirmed source that shows them planned, funded, under way or done. A confirmed source can also be about a commitment without showing progress.
        </InfoTip>
      </p>
    </div>
  )
}

/** Before anything is confirmed there is nothing to report, and the page says why. */
function NothingConfirmed({ read, onReview }: { read: number; onReview: () => void }) {
  return (
    <Card className="items-start gap-3">
      <ListChecksIcon className="size-6 text-primary" aria-hidden="true" />
      <h2 className="type-title">Nothing confirmed yet</h2>
      <p className="max-w-prose text-pretty">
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
