import type { Schemas, TrailRow, WorkspaceRow } from "@/api/client"
import { BUCKET, type Relationship } from "@/lib/labels"

/** One confirmed source of a trail, with what a person said it shows and when they said so. */
export type Recorded = {
  ev: Schemas["EvidenceItem"]
  /** The group its relationship belongs to; one the API hasn't sent counts as supporting. */
  bucket: string
  confirmedAt: string | null
  relationship: Relationship | undefined
  /** The decision that put it here. */
  linkId: number
  /** The page as an archive kept it, when it did. */
  savedCopy: Schemas["SourceCopy"] | null
}

const UNRELATED = "Probably unrelated"

/** A trail's sources in the order they were published, the ones without a date last. */
export function inDateOrder(t: TrailRow): { counted: Recorded[]; unrelated: Recorded[] } {
  // the evidence, its relationships and its confirmations run in step
  const all = t.evidence
    .map((ev, i) => ({ ev, bucket: BUCKET[t.relationships[i] ?? ""] ?? "Supporting", confirmedAt: t.confirmed_at[i] ?? null, relationship: t.relationships[i], linkId: t.link_ids[i], savedCopy: t.saved_copies[i] ?? null }))
    .sort((a, b) => (a.ev.published_on ?? "9999").localeCompare(b.ev.published_on ?? "9999"))
  return { counted: all.filter((r) => r.bucket !== UNRELATED), unrelated: all.filter((r) => r.bucket === UNRELATED) }
}

/** How many confirmed sources a promise has, the ones found to be unrelated left out. */
export const countedSources = (row: WorkspaceRow): number => row.trail.reduce((n, t) => n + inDateOrder(t).counted.length, 0)

/** What a source has to be to a promise to show that something happened. The API decides a promise's result by the same two. */
const SHOWS_IT: (Relationship | undefined)[] = ["direct_implementation", "budget"]

/** Everything a person confirmed for a promise: the sources that show it, and the ones that don't. */
export function sourcesOf(row: WorkspaceRow): { proof: Recorded[]; others: Recorded[] } {
  const all = row.trail.flatMap((t) => {
    const { counted, unrelated } = inDateOrder(t)
    return [...counted, ...unrelated]
  })
  return {
    proof: all.filter((s) => SHOWS_IT.includes(s.relationship)),
    others: all.filter((s) => !SHOWS_IT.includes(s.relationship)),
  }
}

/** The day the official sites were last searched for a promise. */
export const lastSearched = (row: WorkspaceRow): string | undefined =>
  row.commitments.flatMap((c) => c.searched_at ?? []).sort().at(-1)

/** How many different pages of each site a person has confirmed as a source. */
export function pagesConfirmed(rows: WorkspaceRow[]): Map<string, number> {
  const urls = new Set(rows.flatMap((row) => row.trail.flatMap((t) => t.evidence.map((ev) => ev.url))))
  const bySite = new Map<string, number>()
  for (const site of [...urls].map(siteOf)) bySite.set(site, (bySite.get(site) ?? 0) + 1)
  return bySite
}

/** The site a source is on, as people say it: "jozsefvaros.hu". */
export function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

/** What a source is called: its title, or its site. One that is only the name of a file reads as words. */
export function titleOf({ title, url }: Pick<Schemas["EvidenceItem"], "title" | "url">): string {
  if (!title) return siteOf(url)
  if (!/^[^\s]+\.(pdf|docx?|xlsx?)$/i.test(title)) return title
  const words = title.replace(/([-_.](pdf|docx?|xlsx?))+$/i, "").replace(/[-_]+/g, " ").trim()
  return words ? words[0].toUpperCase() + words.slice(1) : title
}

/** A title so that it can be told from others at a glance: a decision's number on its own, then its name without a word that is there twice in a row. */
export function nameOf(ev: Pick<Schemas["EvidenceItem"], "title" | "url">): { number: string; name: string } {
  const title = titleOf(ev)
  const number = /^\d{1,4}\/\d{4}(?=\s)/.exec(title)?.[0] ?? ""
  return { number, name: title.slice(number.length).trim().replace(/(?<!\p{L})(\p{L}{4,}) \1(?!\p{L})/giu, "$1") }
}

/** Where on its site a page is, with its letters readable: "/hirek/felújítás". Nothing for the front page. */
export function pathOf(url: string): string {
  if (!URL.canParse(url)) return ""
  const { pathname, search } = new URL(url)
  const path = search ? pathname + search : pathname.replace(/\/$/, "")
  try {
    // signs that can't be seen, such as those that turn the direction of what follows, stay written out
    return decodeURI(path).replace(/\p{C}/gu, encodeURIComponent)
  } catch {
    return path // a "%" that stands for nothing
  }
}
