import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { RowList } from "@/components/review/row-list"
import { PrefsProvider } from "@/lib/prefs"
import { candidate, row } from "@/test/fixtures"
import { tracked } from "@/test/site"

function renderList(over: Partial<React.ComponentProps<typeof RowList>> = {}) {
  const props = {
    rows: [
      row({ id: 1, kind: "objective", group: [candidate({ id: 1, suggested_type: "objective", normalized_title: "Zöld város", source_page: 8, source_excerpt: "Stratégiai cél: zöld város" })] }),
      row({ id: 2, kind: "measure", group: [candidate({ id: 2, normalized_title: "Fák ültetése", source_page: 6 }), candidate({ id: 3, normalized_title: "Fák ültetése", source_page: 138 })] }),
    ],
    showStage: false,
    cursor: null,
    selected: new Set<number>(),
    onOpen: vi.fn(),
    onSelectMany: vi.fn(),
    ...over,
  }
  const client = new QueryClient()
  client.setQueryData(["meta"], { language_code: "hu" })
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

  it("is one list, with the rows in the order given", () => {
    renderList()
    expect(within(screen.getByRole("list")).getAllByRole("listitem")).toHaveLength(2)
    const titles = screen.getAllByRole("button", { name: /ültetése|város/ }).map((b) => b.textContent)
    expect(titles).toEqual(["Zöld város", "Fák ültetése"])
  })

  it("cites the page of each row, and every page of a repeated passage", () => {
    renderList()
    expect(screen.getByText("Page 8")).toBeInTheDocument()
    expect(screen.getByText("Pages 6, 138")).toBeInTheDocument()
  })

  it("shows the quote under the title of what is to be confirmed", () => {
    renderList()
    expect(screen.getByText("Stratégiai cél: zöld város")).toBeInTheDocument()
  })

  it("marks the strategy's words with their language, and the English reading aid not", () => {
    renderList({
      rows: [row({ id: 1, group: [candidate({ id: 1, normalized_title: "Fák ültetése", source_excerpt: "Fákat ültetünk", note: { title_en: "Tree planting" } as never })] })],
    })
    expect(screen.getByText("Fák ültetése")).toHaveAttribute("lang", "hu")
    expect(screen.getByText("Fákat ültetünk")).toHaveAttribute("lang", "hu")
    expect(screen.getByRole("button", { name: "Tree planting · Fák ültetése" })).not.toHaveAttribute("lang")
  })

  it("opens a row from its title, which a keyboard user can reach", async () => {
    const { onOpen } = renderList()
    await userEvent.click(screen.getByRole("button", { name: "Fák ültetése" }))
    expect(onOpen).toHaveBeenCalledWith(2)
  })

  it("marks the cursor row for assistive technology", () => {
    renderList({ cursor: 1 })
    expect(screen.getByRole("button", { name: "Zöld város" })).toHaveAttribute("aria-current", "true")
    expect(screen.getByRole("button", { name: "Fák ültetése" })).not.toHaveAttribute("aria-current")
  })

  it("selects a row with its box", async () => {
    const { onSelectMany } = renderList()
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Fák ültetése" }))
    expect(onSelectMany).toHaveBeenCalledWith([2], true)
  })

  it("treats a click on the space around a checkbox as a click on the box, a bigger target", async () => {
    const { onSelectMany, onOpen } = renderList()
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Fák ültetése" }).closest("[data-slot=select-row]")!)
    expect(onSelectMany).toHaveBeenCalledWith([2], true)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it("names the stage on each row only when stages are mixed", () => {
    renderList({ showStage: true })
    expect(within(screen.getByRole("button", { name: "Zöld város" }).closest("li")!).getByText("To confirm")).toBeInTheDocument()
  })

  it("says a row is being searched instead of offering to search it again", () => {
    renderList({
      rows: [row({ id: 7, stage: "search", group: [candidate({ id: 7, normalized_title: "Napelemek" })], commitments: [{ id: 70 } as never] })],
      onSearch: vi.fn(),
      searching: new Set([70]),
    })
    expect(screen.getByRole("status")).toHaveTextContent("Searching…")
    expect(screen.queryByRole("button", { name: "Find evidence" })).not.toBeInTheDocument()
  })

  it("counts a done row's sources, but not the ones found to be unrelated", () => {
    const [t] = tracked(9, "Fák", {}).trail
    const source = (id: number) => ({ ...t.evidence[0], id })
    const trail = { ...t, evidence: [source(1), source(2), source(3)], relationships: ["supporting", "probably_unrelated", "budget"], link_ids: [1, 2, 3] }
    renderList({ rows: [row({ id: 9, stage: "done", evidence: 3, trail: [trail as never] })] })
    expect(screen.getByText("2 sources")).toBeInTheDocument()
  })

  it("says a done row's search found nothing, rather than counting zero sources", () => {
    renderList({ rows: [row({ id: 9, stage: "done", evidence: 0, trail: [] })] })
    expect(screen.getByText("Nothing found")).toBeInTheDocument()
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

  it("starts the evidence search from a 'to search' row without opening it", async () => {
    const onSearch = vi.fn()
    const onOpen = vi.fn()
    renderList({
      rows: [row({ id: 7, stage: "search", group: [candidate({ id: 7, normalized_title: "Napelemek" })] })],
      onSearch,
      onOpen,
    })
    await userEvent.click(screen.getByRole("button", { name: "Find evidence" }))
    expect(onSearch).toHaveBeenCalledOnce()
    expect(onOpen).not.toHaveBeenCalled()
  })
})
