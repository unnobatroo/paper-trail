import type { WorkspaceRow } from "@/api/client"
import type { Tone } from "@/lib/labels"

/**
 * What the record says about one confirmed commitment, for the overview. Only evidence a person
 * confirmed counts as progress: a suggested match is "to review", never "done".
 */
export type Verdict = "done" | "progress" | "gap" | "review" | "unsearched"

/** In the order the overview's bar draws them: settled first, then what is still open. */
export const VERDICTS: { key: Verdict; label: string; hint: string; tone: Tone }[] = [
  { key: "done", label: "Done, with evidence", hint: "A confirmed source says the work was completed", tone: "green" },
  { key: "progress", label: "Evidence of progress", hint: "Confirmed sources show it planned, funded or under way", tone: "blue" },
  { key: "gap", label: "Searched, nothing found", hint: "The official sources were searched and say nothing about it", tone: "amber" },
  { key: "review", label: "Matches to review", hint: "The search found possible sources; a person hasn't judged them yet", tone: "purple" },
  { key: "unsearched", label: "Not searched yet", hint: "Confirmed, but nobody has looked for evidence", tone: "grey" },
]

/**
 * A row's verdict, or null when it isn't a tracked commitment: still to confirm, rejected, or one
 * that names no action to look for (a goal, an indicator, a heading).
 */
export function verdictOf(row: WorkspaceRow): Verdict | null {
  if (row.stage === "confirm" || row.stage === "rejected") return null
  if (row.trail.some((t) => t.status === "completed")) return "done"
  if (row.evidence > 0) return "progress"
  if (row.stage === "review") return "review"
  if (row.stage === "search") return "unsearched"
  // done without evidence: searched and nothing found, or never searchable
  return row.searchable ? "gap" : null
}

export type Overview = {
  /** Mentions read from the strategy, headings left out, rejected ones too. */
  read: number
  /** Confirmed by a person as commitments of the municipality. */
  confirmed: number
  /** Of those, the ones there is something to look for. */
  tracked: number
  /** Searched at least once. */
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
  for (const row of rows) {
    if (row.stage === "rejected" || row.heading) continue
    read++
    if (row.stage === "confirm") continue
    confirmed++
    const verdict = verdictOf(row)
    if (verdict) counts[verdict]++
    else untrackable++
  }
  const tracked = confirmed - untrackable
  return {
    read,
    confirmed,
    tracked,
    searched: tracked - counts.unsearched,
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
