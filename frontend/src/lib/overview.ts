import { CalendarClockIcon, CalendarX2Icon, CircleCheckIcon, HourglassIcon, ScaleIcon, SearchXIcon, TrendingUpIcon, type LucideIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import type { Tone } from "@/lib/labels"

/** What the record says about one tracked commitment. The API decides it; this is its wording. */
export type Verdict = NonNullable<WorkspaceRow["verdict"]>

/** In the order the overview's bar draws them: settled first, then what is still open. */
export const VERDICTS: { key: Verdict; label: string; hint: string; tone: Tone; icon: LucideIcon }[] = [
  { key: "done", label: "Done, with evidence", hint: "A confirmed source says the work was completed", tone: "green", icon: CircleCheckIcon },
  { key: "progress", label: "Evidence of progress", hint: "Confirmed sources show it planned, funded or under way", tone: "blue", icon: TrendingUpIcon },
  { key: "gap", label: "No evidence found yet", hint: "Our search of the official sources hasn't found any. That doesn't mean nothing was done", tone: "amber", icon: SearchXIcon },
  { key: "review", label: "Matches to review", hint: "The search found possible sources; a person hasn't judged them yet", tone: "purple", icon: ScaleIcon },
  { key: "unsearched", label: "Waiting for a search", hint: "Confirmed; its evidence search hasn't run yet, or hasn't finished for all of it", tone: "grey", icon: HourglassIcon },
]

/** A row's verdict, or null when it isn't a tracked commitment (the API's `verdict`). */
export const verdictOf = (row: WorkspaceRow): Verdict | null => row.verdict ?? null

export type Overview = {
  /** Rows read from the strategy, without headings and without the ones a person rejected. */
  read: number
  /** Confirmed by a person as commitments of the municipality. */
  confirmed: number
  /** Of those, the ones there is something to look for. */
  tracked: number
  /** Searched in full: every part of it (its matches may still wait for review). */
  searched: number
  /** With confirmed evidence of progress or completion. */
  evidenced: number
  /** Confirmed, but nothing to look for: goals, indicators, headings. */
  untrackable: number
  counts: Record<Verdict, number>
}

export function summarise(rows: WorkspaceRow[]): Overview {
  const counts: Record<Verdict, number> = { done: 0, progress: 0, gap: 0, review: 0, unsearched: 0 }
  let read = 0
  let confirmed = 0
  let untrackable = 0
  let searched = 0
  for (const row of rows) {
    if (row.stage === "rejected" || row.heading) continue
    read++
    if (row.stage === "confirm") continue
    confirmed++
    const verdict = verdictOf(row)
    if (verdict) {
      counts[verdict]++
      // coverage comes from the API: a row with a match to review can still have a part unsearched
      if (row.searched) searched++
    } else untrackable++
  }
  const tracked = confirmed - untrackable
  return {
    read,
    confirmed,
    tracked,
    searched,
    evidenced: counts.done + counts.progress,
    untrackable,
    counts,
  }
}

/** A share as people say it: "0%" only for nothing, "<1%" for a sliver, whole percents otherwise. */
export function percent(part: number, whole: number): string {
  if (!whole || !part) return "0%"
  const p = (part / whole) * 100
  return p < 1 ? "<1%" : `${Math.round(p)}%`
}

/** Where a commitment stands against the year it was promised by. The API decides it. */
export type Deadline = NonNullable<WorkspaceRow["deadline"]>

/** The deadlines worth a look; a "later" one only shows its year. */
export const DEADLINES: { key: Exclude<Deadline, "later">; label: string; hint: string; tone: Tone; icon: LucideIcon }[] = [
  { key: "passed", label: "Deadline passed", hint: "Its year is over and no confirmed source says it was completed", tone: "amber", icon: CalendarX2Icon },
  { key: "soon", label: "Due this year or next", hint: "No confirmed source says it was completed yet", tone: "blue", icon: CalendarClockIcon },
]

/** A day from the address ("2026-12-01"), or nothing: anyone can type anything there. */
export function asDay(value: string | null): string {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : ""
}

/** How many of a row's sources a person confirmed on or after a day ("2026-12-01"), in the reader's time zone. */
export function newSources(row: WorkspaceRow, since: string): number {
  const from = new Date(`${since}T00:00`)
  return row.trail.flatMap((t) => t.confirmed_at).filter((at) => at !== null && new Date(at) >= from).length
}
