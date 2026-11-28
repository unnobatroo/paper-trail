import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import type { LinkView } from "@/api/client"
import { MatchCompare } from "@/components/match-compare"
import { ReviewQueue, reviewItems } from "@/components/review-queue"
import { displayTitle } from "@/lib/labels"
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
  group: [candidate({ id: 1, normalized_title: "M1.1.1 Plant trees", source_excerpt: "We will plant 500 trees." })],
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
    render(<ReviewQueue items={items} cursor={12} onOpen={onOpen} />)
    expect(screen.getByText(/Plant trees · p\. 6/)).toBeInTheDocument() // the commitment, without its plan code
    expect(screen.getByRole("button", { name: "Stronger source" })).toHaveAttribute("aria-current", "true")
    expect(within(screen.getByRole("button", { name: "Weaker source" }).closest("tr")!).getByText("40%")).toBeInTheDocument()
  })

  it("opens a match from anywhere on its row", async () => {
    const onOpen = vi.fn()
    render(<ReviewQueue items={reviewItems([trees])} cursor={null} onOpen={onOpen} />)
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
})

describe("titles", () => {
  it("lose the plan code in front", () => {
    expect(displayTitle("M1.1.1 Épületenergia programok")).toBe("Épületenergia programok")
    expect(displayTitle("A1.2.2. Minden fa érték!")).toBe("Minden fa érték!")
    expect(displayTitle("Sz1.3 Fiatalok")).toBe("Fiatalok")
    expect(displayTitle("2.2.1 Zöld udvarok")).toBe("Zöld udvarok")
    // a bare number is part of the title, not a code
    expect(displayTitle("2030-ig 500 fa")).toBe("2030-ig 500 fa")
    expect(displayTitle("500 méteres zöldterület")).toBe("500 méteres zöldterület")
  })
})
