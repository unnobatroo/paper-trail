import type { Candidate, WorkspaceRow } from "@/api/client"
import { displayTitle } from "@/lib/labels"

/** The source mention the panel shows: the one picked, else the first still open, else the first. */
export function shown(row: WorkspaceRow, picked?: number): Candidate {
  return (
    row.group.find((c) => c.id === picked) ??
    row.group.find((c) => c.review_status === "unreviewed") ??
    row.group[0]
  )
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

/** A row's title, cleaned, with the code its shown mention recorded taken off. */
export function rowCleanTitle(row: WorkspaceRow): string {
  return cleanTitle(row.title, shown(row).code)
}

/** The title a row shows in the table: the English reading aid first when the reader wants English. */
export function rowTitle(row: WorkspaceRow, english: boolean): string {
  const title = rowCleanTitle(row)
  const en = shown(row).note?.title_en
  return english && en ? `${en} · ${title}` : title
}

/** Letters and digits only, so wording that differs only in spacing, case or punctuation compares equal. */
const plain = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")

/** Whether a quote says nothing but the title again (plan code and punctuation aside). */
export function repeatsTitle(quote: string, title: string): boolean {
  return plain(displayTitle(quote)) === plain(displayTitle(title))
}
