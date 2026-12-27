import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { WorkspaceRow } from "@/api/client"
import { RowList } from "@/components/review/row-list"
import { PrefsProvider } from "@/lib/prefs"
import { byTopic } from "@/lib/rows"
import { candidate, row } from "@/test/fixtures"

const TOPICS = [{ code: "green", label: "Trees and parks" }]

function renderList({ rows, ...over }: Partial<React.ComponentProps<typeof RowList>> & { rows?: WorkspaceRow[] } = {}) {
  const props = {
    groups: byTopic(rows ?? [
      row({ id: 1, kind: "objective", group: [candidate({ id: 1, suggested_type: "objective", normalized_title: "Zöld város", source_page: 8, source_excerpt: "Stratégiai cél: zöld város" })] }),
      row({ id: 2, kind: "measure", group: [candidate({ id: 2, normalized_title: "Fák ültetése", source_page: 6 }), candidate({ id: 3, normalized_title: "Fák ültetése", source_page: 138 })] }),
    ], TOPICS),
    cursor: null,
    selected: new Set<number>(),
    onOpen: vi.fn(),
    onSelectMany: vi.fn(),
    ...over,
  }
  const client = new QueryClient()
  client.setQueryData(["meta"], { language_code: "hu", topics: TOPICS })
  render(
    <QueryClientProvider client={client}>
      <PrefsProvider>
        <RowList {...props} />
      </PrefsProvider>
    </QueryClientProvider>,
  )
  return props
}

describe("RowList", () => {
  beforeEach(() => localStorage.clear())

  it("puts the promises under their topics, each in the order of the strategy", () => {
    renderList({
      rows: [
        row({ id: 1, group: [candidate({ id: 1, normalized_title: "Kutak", source_page: 3 })] }),
        row({ id: 2, topic: "green", group: [candidate({ id: 2, normalized_title: "Fasor", source_page: 9 })] }),
        row({ id: 3, topic: "green", group: [candidate({ id: 3, normalized_title: "Park", source_page: 5 })] }),
      ],
    })
    expect(screen.getAllByRole("button").map((b) => b.querySelector("[lang]")?.textContent ?? b.textContent)).toEqual(["Trees and parks2 promises", "Park", "Fasor", "Everything else1 promise", "Kutak"])
  })

  it("shows the quote under the title of what is to be confirmed", () => {
    renderList({ rows: [row({ id: 1, group: [candidate({ id: 1, normalized_title: "Zöld város", source_excerpt: "Több fát ültetünk." })] })] })
    expect(screen.getByText("Több fát ültetünk.")).toBeInTheDocument()
  })

  it("marks the strategy's words with their language, and the English reading aid not", () => {
    renderList({
      rows: [row({ id: 1, group: [candidate({ id: 1, normalized_title: "Fák ültetése", source_excerpt: "Fákat ültetünk", note: { title_en: "Tree planting" } as never })] })],
    })
    expect(screen.getByText("Fák ültetése")).toHaveAttribute("lang", "hu")
    expect(screen.getByText("Fákat ültetünk")).toHaveAttribute("lang", "hu")
    expect(screen.getByRole("button", { name: "Tree planting · Fák ültetése, To confirm" })).not.toHaveAttribute("lang")
  })

  it("opens a row from its title, which a keyboard user can reach", async () => {
    const { onOpen } = renderList()
    await userEvent.click(screen.getByRole("button", { name: "Fák ültetése, To confirm" }))
    expect(onOpen).toHaveBeenCalledWith(2)
  })

  it("marks the cursor row for assistive technology", () => {
    renderList({ cursor: 1 })
    expect(screen.getByRole("button", { name: "Zöld város, To confirm" })).toHaveAttribute("aria-current", "true")
    expect(screen.getByRole("button", { name: "Fák ültetése, To confirm" })).not.toHaveAttribute("aria-current")
  })

  it("selects a row with its box", async () => {
    const { onSelectMany } = renderList()
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Fák ültetése" }))
    expect(onSelectMany).toHaveBeenCalledWith([2], true)
  })

  it("says which row is being searched", () => {
    renderList({
      rows: [row({ id: 7, stage: "search", group: [candidate({ id: 7, normalized_title: "Napelemek" })], commitments: [{ id: 70 } as never] })],
      searching: new Set([70]),
    })
    expect(screen.getByRole("button", { name: "Napelemek, Searching…" })).toBeInTheDocument()
  })

  it("tells an empty list from one its filters emptied", () => {
    renderList({ rows: [] })
    expect(screen.getByText("Nothing to show here.")).toBeInTheDocument()
    renderList({ rows: [], filtered: true })
    expect(screen.getByText("Nothing matches these filters.")).toBeInTheDocument()
  })

  it("does not repeat a quote that is only the title again", () => {
    renderList({
      rows: [row({ id: 5, title: "Zöld város", group: [candidate({ id: 5, normalized_title: "Zöld város", source_excerpt: "Zöld város" })] })],
    })
    expect(screen.getAllByText("Zöld város")).toHaveLength(1)
  })

  it("says how many of a topic are ticked, also while it is folded", async () => {
    renderList({ selected: new Set([2]) })
    const topic = screen.getByRole("button", { name: "Everything else1 of 2selected" })
    await userEvent.click(topic)
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    expect(topic).toHaveAccessibleName("Everything else1 of 2selected")
  })

  it("has no boxes where nothing can be done with several at once, and says each result", () => {
    renderList({ onSelectMany: undefined, rows: [row({ id: 9, stage: "done", verdict: "gap", group: [candidate({ id: 9, normalized_title: "Napelemek" })] })] })
    expect(screen.getByRole("button", { name: "Napelemek, No evidence found yet" })).toBeInTheDocument()
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
  })
})
