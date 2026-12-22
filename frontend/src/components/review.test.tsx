import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import type { LinkView } from "@/api/client"
import { MatchCompare } from "@/components/match-compare"
import { ReviewQueue, reviewItems } from "@/components/review-queue"
import { readableQuote } from "@/lib/labels"
import { cleanTitle } from "@/lib/rows"
import { PrefsProvider } from "@/lib/prefs"
import { candidate, row } from "@/test/fixtures"

function match(id: number, score: number, title: string): LinkView {
  return {
    link: {
      id, commitment_id: 1, evidence_id: id, features: {}, score, suggested_relationship: "supporting",
      reasons: ["same place"], relationship: null, review_status: "unreviewed",
    },
    evidence: {
      id, commitment_id: 1, url: `https://city.example/${id}`, title, publisher: "City", published_on: "2025-01-01",
      snippet: "", organisations: [], locations: [], dates_mentioned: [], status_hint: "completed",
      status_excerpt: "The trees were planted.", polarity: "affirmative", flags: [], procurement_ids: [], parcels: [],
    },
    budgets: [],
    note: null,
  } as unknown as LinkView
}

const trees = row({
  id: 1,
  stage: "review",
  title: "M1.1.1 Plant trees",
  group: [candidate({ id: 1, normalized_title: "M1.1.1 Plant trees", code: "M1.1.1", source_excerpt: "We will plant 500 trees." })],
  pending: [match(11, 0.4, "Weaker source"), match(12, 0.9, "Stronger source")],
})

function wrap(children: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return (
    <QueryClientProvider client={client}>
      <PrefsProvider>{children}</PrefsProvider>
    </QueryClientProvider>
  )
}

describe("review queue", () => {
  it("lists one row per match, the best match of each commitment first, under its commitment", () => {
    const items = reviewItems([trees])
    expect(items.map((it) => it.match.link.id)).toEqual([12, 11])
    const onOpen = vi.fn()
    render(wrap(<ReviewQueue items={items} cursor={12} onOpen={onOpen} />))
    expect(screen.getByRole("cell", { name: "Plant trees · p. 6" })).toBeInTheDocument() // the commitment, without its plan code
    expect(screen.getByRole("button", { name: "Stronger source" })).toHaveAttribute("aria-current", "true")
    expect(within(screen.getByRole("button", { name: "Weaker source" }).closest("tr")!).getByText("40%")).toBeInTheDocument()
  })

  it("opens a match from anywhere on its row", async () => {
    const onOpen = vi.fn()
    render(wrap(<ReviewQueue items={reviewItems([trees])} cursor={null} onOpen={onOpen} />))
    await userEvent.click(screen.getByText("Weaker source").closest("tr")!)
    expect(onOpen).toHaveBeenCalledWith(11)
  })
})

describe("match comparison", () => {
  it("puts the promise beside the source, and 1 to 5 pick how they relate", async () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ detail: "x" }), { status: 404 }))
    render(wrap(<MatchCompare item={reviewItems([trees])[0]} />))
    expect(screen.getByText("We will plant 500 trees.", { exact: false })).toBeInTheDocument()
    expect(screen.getByText("The trees were planted.", { exact: false })).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: /supporting evidence/ })).toBeChecked() // the suggestion
    await userEvent.keyboard("1")
    expect(screen.getByRole("radio", { name: /evidence it happened/ })).toBeChecked()
  })

  it("waits for the quote before anything can be judged, and brings Why matched into view", async () => {
    const listed = match(12, 0.9, "Source")
    listed.evidence!.status_excerpt = null
    const detail = { ...listed, evidence: { ...listed.evidence!, snippet: "The trees were planted." } }
    let answer!: (response: Response) => void
    const waiting = new Promise<Response>((resolve) => (answer = resolve))
    const asked: string[] = []
    vi.stubGlobal("fetch", (request: Request) => {
      asked.push(request.method)
      // no review key needed: anyone may decide
      return request.url.includes("/api/links/") ? waiting : Promise.resolve(new Response("{}", { headers: { "content-type": "application/json" } }))
    })
    const scrolled = vi.fn()
    Element.prototype.scrollIntoView = scrolled // jsdom has none
    render(wrap(<MatchCompare item={{ row: trees, match: listed }} />))
    expect(screen.getByRole("status", { name: "Loading the quote" })).toBeInTheDocument()
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Confirm match" })).toBeDisabled()
    await userEvent.keyboard("1cr")
    expect(asked).not.toContain("POST")

    answer(new Response(JSON.stringify(detail), { headers: { "content-type": "application/json" } }))
    expect(await screen.findByText("The trees were planted.", { exact: false })).toBeInTheDocument()
    expect(screen.queryByRole("status", { name: "Loading the quote" })).not.toBeInTheDocument()
    expect(screen.getByRole("radio", { name: /supporting evidence/ })).toBeChecked() // the 1 was ignored
    expect(screen.getByRole("button", { name: "Confirm match" })).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: "Why matched" }))
    expect(scrolled.mock.contexts).toEqual([screen.getByRole("region", { name: "Why matched" })])
    delete (Element.prototype as Partial<Element>).scrollIntoView
  })
})

describe("quotes", () => {
  it("show a symbol font's private-use bullets as bullets, on one line", () => {
    expect(readableQuote("lakóházak csökken \n\uf0b7 lakóházak  kibocsátása")).toBe("lakóházak csökken • lakóházak kibocsátása")
  })

  it("leave out the marks the parser put between pages", () => {
    expect(readableQuote("<!-- page 6 -->\nA stratégia <!-- image --> célja")).toBe("A stratégia célja")
  })

  it("leave out the marks of a heading, and keep a # inside a line", () => {
    expect(readableQuote("<!-- page 6 -->## 2. Bevezető háttér\n\n### Célok\nA #klíma és a 2 # jel")).toBe(
      "2. Bevezető háttér Célok A #klíma és a 2 # jel",
    )
  })
})

describe("titles", () => {
  it("lose the plan code their mention recorded, and nothing else", () => {
    expect(cleanTitle("M1.1.1 Épületenergia programok", "M1.1.1")).toBe("Épületenergia programok")
    expect(cleanTitle("A1.2.2. Minden fa érték!", "A1.2.2")).toBe("Minden fa érték!")
    expect(cleanTitle("2.2.1 Zöld udvarok", "2.2.1")).toBe("Zöld udvarok")
    // without a recorded code, a first word that looks like one stays
    expect(cleanTitle("CO2 kibocsátás csökkentése", null)).toBe("CO2 kibocsátás csökkentése")
    expect(cleanTitle("500 méteres zöldterület", null)).toBe("500 méteres zöldterület")
    // a dotted section number comes off even when no code was recorded
    expect(cleanTitle("2.1. Kerületi klímavédelmi jövőkép", null)).toBe("Kerületi klímavédelmi jövőkép")
    expect(cleanTitle("2030. évi cél", null)).toBe("2030. évi cél")
  })
})

describe("match comparison of a row with several mentions", () => {
  it("shows the mention the match was found for, not the row's first one", () => {
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ detail: "x" }), { status: 404 }))
    const two = row({
      id: 1,
      stage: "review",
      title: "Plant trees",
      group: [
        candidate({ id: 1, review_status: "rejected", source_page: 4, source_excerpt: "Rejected wording." }),
        candidate({ id: 2, review_status: "accepted", source_page: 9, source_excerpt: "Accepted wording." }),
      ],
      commitments: [{ id: 1, candidate_id: 2 } as never],
      pending: [match(12, 0.9, "Source")],
    })
    render(wrap(<MatchCompare item={reviewItems([two])[0]} />))
    expect(screen.getByText("Accepted wording.", { exact: false })).toBeInTheDocument()
    expect(screen.queryByText("Rejected wording.", { exact: false })).not.toBeInTheDocument()
    expect(screen.getByText(/p\. 9/)).toBeInTheDocument()
  })
})
