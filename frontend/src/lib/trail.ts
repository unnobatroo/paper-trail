import type { Schemas, TrailRow } from "@/api/client"
import { BUCKET } from "@/lib/labels"

/** One confirmed source of a trail, with what a person said it shows and when they said so. */
export type Recorded = {
  ev: Schemas["EvidenceItem"]
  /** The group its relationship belongs to; one the API hasn't sent counts as supporting. */
  bucket: string
  confirmedAt: string | null
}

const UNRELATED = "Probably unrelated"

/** A trail's sources in the order they were published, the ones without a date last. */
export function inDateOrder(t: TrailRow): { counted: Recorded[]; unrelated: Recorded[] } {
  // the evidence, its relationships and its confirmations run in step
  const all = t.evidence
    .map((ev, i) => ({ ev, bucket: BUCKET[t.relationships[i] ?? ""] ?? "Supporting", confirmedAt: t.confirmed_at[i] ?? null }))
    .sort((a, b) => (a.ev.published_on ?? "9999").localeCompare(b.ev.published_on ?? "9999"))
  return { counted: all.filter((r) => r.bucket !== UNRELATED), unrelated: all.filter((r) => r.bucket === UNRELATED) }
}

/** How many of a trail's sources a person found related. */
export const countedSources = (t: TrailRow): number => inDateOrder(t).counted.length

/** The day of the latest source that says the work was completed, when one has a date. */
export function completedOn(trail: TrailRow[]): string | undefined {
  return trail
    .flatMap((t) => inDateOrder(t).counted)
    .filter((r) => r.ev.status_hint === "completed" && r.ev.published_on)
    .at(-1)?.ev.published_on ?? undefined
}

/** The site a source is on, as people say it: "jozsefvaros.hu". */
export function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}
