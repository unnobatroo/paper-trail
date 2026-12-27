import type { Candidate, LinkView, WorkspaceRow } from "@/api/client"
import { NO_TOPIC, type Topic } from "@/lib/filters"
import { displayTitle, readableQuote } from "@/lib/labels"

/** The source mention the panel shows: the one picked, else the first still open, else the first. */
export function shown(row: WorkspaceRow, picked?: number): Candidate {
  return (
    row.group.find((c) => c.id === picked) ??
    row.group.find((c) => c.review_status === "unreviewed") ??
    row.group[0]
  )
}

/** The mention that speaks for a row in public: the first a person confirmed. */
export function confirmed(row: WorkspaceRow): Candidate | undefined {
  return row.group.find((c) => c.review_status === "accepted")
}

/** The mention whose wording the list shows: the row's first, since the API puts mentions with
 * something to say ahead of bare headings (whether or not they are decided yet). */
export function quoteOf(row: WorkspaceRow): Candidate {
  return row.group[0]
}

/** The lowest page any mention of the row sits on: where the row belongs in the strategy's order. */
export function firstPage(row: WorkspaceRow): number {
  return Math.min(...row.group.map((m) => m.source_page))
}

/** Rows in the order of the strategy: by first page, then as listed. */
export function inStrategyOrder(rows: WorkspaceRow[]): WorkspaceRow[] {
  return rows.toSorted((a, b) => firstPage(a) - firstPage(b) || a.id - b.id)
}

export type TopicGroup = { topic: Topic; rows: WorkspaceRow[] }

/** Rows by topic, the topics as the API lists them, each in the order of the strategy: the order of every list by topic. */
export function byTopic(rows: WorkspaceRow[], topics: Topic[]): TopicGroup[] {
  const ordered = inStrategyOrder(rows)
  const topicOf = (row: WorkspaceRow) => topics.find((t) => t.code === row.topic) ?? NO_TOPIC
  return [...topics, NO_TOPIC]
    .map((topic) => ({ topic, rows: ordered.filter((row) => topicOf(row).code === topic.code) }))
    .filter((group) => group.rows.length > 0)
}

/** A row's matches still to judge, the best first. */
export function bestFirst(row: WorkspaceRow): LinkView[] {
  return row.pending.toSorted((a, b) => b.link.score - a.link.score)
}

/** One match to judge, with the row it was found for. */
export type ReviewItem = { row: WorkspaceRow; match: LinkView }

/** Every match still to judge, row by row, the best match of each first. */
export function reviewItems(rows: WorkspaceRow[]): ReviewItem[] {
  return rows.flatMap((row) => bestFirst(row).map((match) => ({ row, match })))
}

/** The mention a match was found for. A row can hold several; the match belongs to the commitment made from one of them. */
export function mentionOf({ row, match }: ReviewItem): Candidate {
  const commitment = row.commitments.find((m) => m.id === match.link.commitment_id)
  return row.group.find((c) => c.id === commitment?.candidate_id) ?? shown(row)
}

/** Whether a mention's quote was found on its page. The API confirms no other. */
export function verified(c: Candidate): boolean {
  return c.excerpt_on_page === true && c.source_excerpt.trim() !== ""
}

/**
 * A title as it reads: markup cleaned, and without the plan code in front ("M1.1.1 Fák" -> "Fák")
 * when the mention recorded that code, or a dotted section number ("2.1."). Nothing else comes
 * off, so "CO2 kibocsátás" or "500 méteres" keep their first word.
 */
export function cleanTitle(title: string, code?: string | null): string {
  const text = displayTitle(title)
  if (code && text.toLowerCase().startsWith(code.toLowerCase()))
    return text.slice(code.length).replace(/^[.:\s]+/, "") || text
  return text.replace(SECTION_NUMBER, "") || text
}

/** A dotted section number in front of a title ("2.1.", "3.2.4"): unlike "CO2" or "500", never part of what it says. */
const SECTION_NUMBER = /^\d+(?:\.\d+)+\.?\s+/

/** A title that is nothing but a plan code ("M1.2.2"): it names a section without saying anything. */
const ONLY_CODE = /^\p{L}{0,3}\d+(?:\.\d+)*\.?$/u

/** The first sentence of a quote, as a name for something that has no title of its own. */
function firstSentence(quote: string): string {
  const text = readableQuote(quote)
  // a period after a number or a roman numeral is an ordinal ("A III. kerület", "2025. június")
  return text.match(/^.+?(?<!(?:^|\s)(?:\d+|[IVXLC]+))[.!?](?=\s|$)/u)?.[0] ?? text
}

/** Whether a title is only a plan code, so the quote has to name the row. */
const namedByQuote = (row: WorkspaceRow, mention: Candidate) =>
  ONLY_CODE.test(cleanTitle(row.title, mention.code).trim()) && !!mention.source_excerpt

/**
 * A row's title as it reads, for the mention shown (or the one given): the plan code taken off,
 * and when the title is only a code, the first sentence of its quote, in the strategy's words.
 */
export function rowCleanTitle(row: WorkspaceRow, mention: Candidate = shown(row)): string {
  return namedByQuote(row, mention) ? firstSentence(mention.source_excerpt) : cleanTitle(row.title, mention.code)
}

/**
 * The quote to show under a row's title, or nothing when it would only say the title again. When
 * the quote's first sentence is the title, the rest of the quote.
 */
export function rowQuote(row: WorkspaceRow, mention: Candidate): string | null {
  if (!mention.source_excerpt) return null
  const quote = readableQuote(mention.source_excerpt)
  if (namedByQuote(row, mention)) return quote.slice(firstSentence(mention.source_excerpt).length).trim() || null
  return repeatsTitle(quote, rowCleanTitle(row, mention)) ? null : quote
}

/** The quote under a row's title in a list, where only its opening shows: nothing when it opens like the title. */
export function listQuote(row: WorkspaceRow, mention: Candidate): string | undefined {
  // a title may have lost an accent, or an article in front
  const opening = (text: string, length: number) => text.normalize("NFD").toLocaleLowerCase().replace(/[^\p{L}\d]/gu, "").slice(0, length)
  const quote = rowQuote(row, mention)
  return quote && !opening(quote, 30).includes(opening(rowCleanTitle(row, mention), 20)) ? quote : undefined
}

/** The pages of a row in order, each once. */
export function pagesOf(row: WorkspaceRow): number[] {
  return [...new Set(row.group.map((m) => m.source_page))].sort((a, b) => a - b)
}

/**
 * The pages of a row as they are cited: "Page 6", "Pages 6, 138" for a repeated passage, and for
 * one repeated all over the strategy the first two and how many more.
 */
export function folio(row: WorkspaceRow): string {
  const pages = pagesOf(row)
  if (pages.length === 1) return `Page ${pages[0]}`
  return pages.length <= 3 ? `Pages ${pages.join(", ")}` : `Pages ${pages.slice(0, 2).join(", ")} +${pages.length - 2}`
}

/** The title a row shows in a list: the English reading aid first when the reader wants English. */
export function rowTitle(row: WorkspaceRow, english: boolean, mention: Candidate = shown(row)): string {
  const title = rowCleanTitle(row, mention)
  const en = mention.note?.title_en
  return english && en ? `${en} · ${title}` : title
}

/** Letters and digits only, so wording that differs only in spacing, case, punctuation or how an
 * accent is encoded (PDFs often store "ö" as "o" plus a combining mark) compares equal. */
const plain = (text: string) => text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")

/** Whether a quote says nothing but the title again (plan code and punctuation aside). */
export function repeatsTitle(quote: string, title: string): boolean {
  return plain(displayTitle(quote)) === plain(displayTitle(title))
}
