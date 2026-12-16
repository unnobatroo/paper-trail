import type { WorkspaceRow } from "@/api/client"
import type { Tone } from "@/lib/labels"

/** What the record says about one tracked commitment. The API decides it; this is its wording. */
export type Verdict = NonNullable<WorkspaceRow["verdict"]>

/** In the order the overview's bar draws them: settled first, then what is still open. */
export const VERDICTS: { key: Verdict; label: string; hint: string; tone: Tone }[] = [
  { key: "done", label: "Done, with evidence", hint: "A confirmed source says the work was completed", tone: "green" },
  { key: "progress", label: "Evidence of progress", hint: "Confirmed sources show it planned, funded or under way", tone: "blue" },
  { key: "gap", label: "Searched, no progress found", hint: "The official sources were searched and show nothing planned, funded or under way", tone: "amber" },
  { key: "review", label: "Matches to review", hint: "The search found possible sources; a person hasn't judged them yet", tone: "purple" },
  { key: "unsearched", label: "Waiting for a search", hint: "Confirmed; nothing is found or suggested yet, because its evidence search hasn't run or hasn't finished", tone: "grey" },
]

/** A row's verdict, or null when it isn't a tracked commitment (the API's `verdict`). */
export const verdictOf = (row: WorkspaceRow): Verdict | null => row.verdict ?? null

export type Overview = {
  /** Mentions read from the strategy, headings left out, rejected ones too. */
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
