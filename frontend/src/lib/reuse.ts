/** What a reader takes along from the site: a citation, a question to the council, a table. */

import type { WorkspaceRow } from "@/api/client"
import { promisePath } from "@/lib/address"
import { day, readableQuote } from "@/lib/labels"
import { NO_TOPIC, VERDICTS, verdictOf, type Topic } from "@/lib/overview"
import { confirmed, folio, pagesOf, quoteOf, rowCleanTitle } from "@/lib/rows"

/** The mention that speaks for a row outside the site. */
const spoken = (row: WorkspaceRow) => confirmed(row) ?? quoteOf(row)
const resultOf = (row: WorkspaceRow) => VERDICTS.find((v) => v.key === verdictOf(row))?.label ?? ""

/** A promise's own address in full, whatever else the reader's address holds. */
export const promiseUrl = (row: WorkspaceRow): string => new URL(promisePath(row.id), window.location.origin).href

/** A promise as it is cited: its title, where it stands in the strategy, what the record says, and when that was read. */
export function citation(row: WorkspaceRow, today = new Date()): string {
  const says = [`“${rowCleanTitle(row, spoken(row))}”`, `Climate strategy, ${folio(row).toLowerCase()}`, resultOf(row)]
  return `${says.filter(Boolean).join(". ")}. Paper Trail, ${promiseUrl(row)} (read ${day(today.toISOString())}).`
}

/** Mail programs cut an address off somewhere past 2,000 characters, and an accent takes six. */
const QUOTE_ROOM = 300

/**
 * A letter asking how a promise stands, open in the reader's own mail program. It has no
 * recipient: whom to ask is the reader's to choose, and nothing is sent from here.
 */
export function askCouncil(row: WorkspaceRow): string {
  const quote = readableQuote(spoken(row).source_excerpt)
  const body = [
    `The climate strategy says on ${folio(row).toLowerCase()}:`,
    `“${quote.length > QUOTE_ROOM ? `${quote.slice(0, QUOTE_ROOM).trimEnd()}…` : quote}”`,
    "How far has this come, and which public document shows it?",
    promiseUrl(row),
  ].join("\r\n\r\n")
  // not URLSearchParams: mail programs show its "+" as a plus sign
  return `mailto:?subject=${encodeURIComponent("A promise in the climate strategy")}&body=${encodeURIComponent(body)}`
}

/** What a spreadsheet would run as a formula. Papa's own pattern misses a cell with a line break in it. */
const FORMULA = /^[=+\-@\t\r]/

/** Promises as a CSV table that opens in a spreadsheet with its accents, and with no cell run as a formula. */
export async function promisesCsv(rows: WorkspaceRow[], topics: Topic[]): Promise<string> {
  const { default: Papa } = await import("papaparse")
  const table = rows.map((row) => ({
    Title: rowCleanTitle(row, spoken(row)),
    Quote: readableQuote(spoken(row).source_excerpt),
    Pages: pagesOf(row).join(", "),
    Type: row.kind,
    ...(topics.length && { Topic: (topics.find((t) => t.code === row.topic) ?? NO_TOPIC).label }),
    "Promised by": row.deadline_year ?? "",
    Result: resultOf(row),
    "Confirmed sources": row.evidence,
    Link: promiseUrl(row),
  }))
  // Excel reads a file as UTF-8 only when it starts with this mark
  return `\uFEFF${Papa.unparse(table, { quotes: true, escapeFormulae: FORMULA })}`
}

/** Hand the reader a file made here. */
export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = Object.assign(document.createElement("a"), { href: url, download: name })
  link.click()
  // Safari still reads the address after the click returns
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
