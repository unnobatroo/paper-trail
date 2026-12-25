/** A promise as the public pages show it, put together from the workspace row and the strategy's map. */

import MiniSearch from "minisearch"

import type { Candidate, Schemas, WorkspaceRow } from "@/api/client"
import { NO_TOPIC, passes, type ListFilter, type Topic } from "@/lib/filters"
import { readableQuote } from "@/lib/labels"
import { RESULTS, type Result } from "@/lib/results"
import { confirmed, rowCleanTitle } from "@/lib/rows"
import { topicLook } from "@/lib/topics"

export type StrategyMap = Schemas["StrategyMap"] & { document_id: number }
export type QuoteLine = Schemas["HighlightBox"]

export type CityPromise = {
  id: number
  row: WorkspaceRow
  /** The mention that speaks for it: the first a person confirmed. */
  mention: Candidate
  title: string
  quote: string
  page: number
  /** A topic's code; NO_TOPIC's when it has none. */
  topic: string
  result: Result
  /** Its sentence on the page, line by line, as shares of the page. Empty when that isn't known. */
  lines: QuoteLine[]
  /** Everything a search looks through, in plain letters. */
  words: string
}

/** Lower case and without accents, so "fak" finds "fák". */
export const plain = (text: string): string => text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")

/** A title that stands in capitals in the strategy, in ordinary letters; every title with a capital first. */
export function calmTitle(title: string): string {
  const shouted = title === title.toUpperCase() && title !== title.toLowerCase()
  const calm = shouted ? title.toLowerCase() : title
  return calm.charAt(0).toUpperCase() + calm.slice(1)
}

const place = (result: Result) => RESULTS.findIndex((r) => r.key === result)

/** The promises a person confirmed and there is something to look for, in the order they are listed. */
export function toPromises(rows: WorkspaceRow[], topics: Topic[], map?: StrategyMap): CityPromise[] {
  const lines = new Map(map?.marks.map((m) => [m.candidate_id, m.boxes]))
  const names = new Map(topics.map((t) => [t.code, t.label]))
  return rows
    .flatMap((row): CityPromise[] => {
      const mention = confirmed(row)
      if (!mention || !row.verdict) return []
      const title = calmTitle(rowCleanTitle(row, mention))
      const quote = readableQuote(mention.source_excerpt)
      const topic = row.topic ?? NO_TOPIC.code
      return [{
        id: row.id, row, mention, title, quote, page: mention.source_page, topic, result: row.verdict,
        lines: lines.get(mention.id!) ?? [],
        words: plain([title, mention.note?.title_en, quote, names.get(topic), topicLook(topic).words].join(" ")),
      }]
    })
    .sort((a, b) => place(a.result) - place(b.result) || a.page - b.page || a.id - b.id)
}

/** What a search looks a word up in. */
export function searchIndex(promises: CityPromise[]): MiniSearch<CityPromise> {
  const index = new MiniSearch<CityPromise>({
    fields: ["words"],
    // the start of a word is enough, and in a longer one a letter may be wrong
    searchOptions: { prefix: true, combineWith: "AND", fuzzy: (word) => (word.length > 4 ? 0.2 : false) },
  })
  index.addAll(promises)
  return index
}

/** The promises that pass the filter and hold every word typed, the best match first. */
export function findPromises(promises: CityPromise[], index: MiniSearch<CityPromise>, filter: ListFilter, text: string): CityPromise[] {
  const typed = plain(text).trim()
  const byId = new Map(promises.map((p) => [p.id, p]))
  const found = typed ? index.search(typed).map((hit) => byId.get(hit.id)!) : promises
  return found.filter((p) => passes(p.row, filter))
}

/** How many of them have each result. */
export function countResults(promises: CityPromise[]): Partial<Record<Result, number>> {
  const counts: Partial<Record<Result, number>> = {}
  for (const { result } of promises) counts[result] = (counts[result] ?? 0) + 1
  return counts
}

/** The words in the promises that a search text stands for: "fak" finds "fák", in plain letters. */
export const wordsFound = (index: MiniSearch<CityPromise>, text: string): Set<string> =>
  new Set(index.search(plain(text).trim()).flatMap((hit) => hit.terms))

/** Whose promises the site has texts of its own for, written by hand. They name them by the id of a mention, which is another promise in another council's data. */
export const WRITTEN_FOR = "Józsefváros"

/** The promise an address names, by any of the mentions of it. */
export const promiseOf = (promises: CityPromise[], id: number): CityPromise | undefined =>
  promises.find((p) => p.id === id) ?? promises.find((p) => p.row.group.some((m) => m.id === id))

/** The box around a promise's sentence, as shares of the page. */
export function sentenceBox(lines: QuoteLine[]): QuoteLine {
  // where the sentence stands isn't known: somewhere in the upper half
  if (!lines.length) return { x: 0, y: 0.3, w: 0, h: 0 }
  const x = Math.min(...lines.map((l) => l.x))
  const y = Math.min(...lines.map((l) => l.y))
  return {
    x,
    y,
    w: Math.max(...lines.map((l) => l.x + l.w)) - x,
    h: Math.max(...lines.map((l) => l.y + l.h)) - y,
  }
}
