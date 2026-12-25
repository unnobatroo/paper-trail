import Papa from "papaparse"
import { describe, expect, it } from "vitest"

import type { WorkspaceRow } from "@/api/client"
import { citation, councilLetter, mailTo, promisesCsv } from "@/lib/reuse"
import { candidate, row } from "@/test/fixtures"
import { tracked } from "@/test/site"

const promise = (excerpt: string, over: Partial<WorkspaceRow> = {}) =>
  row({ group: [candidate({ id: 45, source_page: 35, source_excerpt: excerpt, review_status: "accepted" })], verdict: "gap", ...over })
const TOPICS = [{ code: "green", label: "Trees and parks" }]

describe("citation", () => {
  it("says what, where, what the record says, and when it was read", () => {
    const text = citation(promise("500 fa 2030-ig"), new Date(2026, 11, 22, 12))
    expect(text).toContain("“Fák ültetése”. Climate strategy, page 35. No evidence found yet. Paper Trail, ")
    expect(text).toContain("/promises/45 (read ")
    expect(text).toMatch(/2026\)\.$/)
  })

  it("never says done without the contract that was cancelled", async () => {
    const done = promise("500 fa", { verdict: "done", contract_changed: true })
    expect(citation(done)).toContain("Evidence it’s done. A contract behind this was later amended or cancelled. Paper Trail, ")
    expect(await promisesCsv([done], [])).toContain('"Evidence it’s done. A contract behind this was later amended or cancelled."')
  })
})

describe("the letter to the council", () => {
  const askCouncil = (...asked: Parameters<typeof councilLetter>) => mailTo(councilLetter(...asked))
  const read = (mailto: string) => decodeURIComponent(mailto.split("&body=")[1])

  it("quotes the promise and names nobody to send it to", () => {
    const mail = askCouncil(promise("500 fa\n 2030-ig & utána"))
    expect(mail).toMatch(/^mailto:\?subject=/)
    expect(read(mail)).toContain("“500 fa 2030-ig & utána”")
    expect(read(mail)).toContain("/promises/45")
  })

  it("writes in the council's own language, and fills in nothing the quote says", () => {
    const letter = { subject: "Kérdés", body: "A {page}. oldalon:\n„{quote}”\n{link}" }
    const mail = askCouncil(promise("500 fa {link}"), letter)
    expect(mail).toContain("subject=K%C3%A9rd%C3%A9s&")
    expect(read(mail)).toMatch(/^A 35\. oldalon:\r\n„500 fa \{link\}”\r\nhttp\S+\/promises\/45$/)
  })

  it("stays short enough for a mail program, accents and all", () => {
    const mail = askCouncil(promise("ő".repeat(2000)))
    expect(read(mail)).toContain("ő…”")
    expect(mail.length).toBeLessThan(2_400)
  })
})

describe("promisesCsv", () => {
  const parsed = async (rows: WorkspaceRow[], topics = TOPICS) =>
    Papa.parse<Record<string, string>>((await promisesCsv(rows, topics)).slice(1), { header: true }).data

  it("gives each promise a line, with quotes, commas and accents intact", async () => {
    const [line] = await parsed([promise('500 "fa", zöld', { topic: "green", deadline_year: 2030, evidence: 1, trail: tracked(45, "Fák", {}).trail })])
    expect(line).toMatchObject({
      Title: "Fák ültetése", Quote: '500 "fa", zöld', Pages: "35", Topic: "Trees and parks",
      "Promised by": "2030", Result: "No evidence found yet", "Confirmed sources": "1",
    })
    expect(line.Link).toMatch(/\/promises\/45$/)
  })

  it.each(["=1+1", "+36 1", "-5%", "@SUM(A1)"])("keeps %j from running as a formula", async (cell) => {
    expect((await parsed([promise(cell)]))[0].Quote).toBe(`'${cell}`)
  })

  it("starts with the mark Excel needs, and leaves topics out where there are none", async () => {
    expect(await promisesCsv([promise("x")], [])).toMatch(/^\uFEFF"Title"/)
    expect((await parsed([promise("x")], []))[0]).not.toHaveProperty("Topic")
  })
})
