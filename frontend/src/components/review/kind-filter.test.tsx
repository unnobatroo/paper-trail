import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { KindFilter } from "@/components/review/kind-filter"

describe("KindFilter", () => {
  it("is one dropdown: each kind that has rows, with its count, and the total", async () => {
    render(<KindFilter counts={{ objective: 3, measure: 2 }} kind="all" onKind={vi.fn()} />)
    const select = screen.getByRole("combobox", { name: "Filter by type" })
    expect(select).toHaveTextContent("All types (5)")
    await userEvent.click(select)
    expect(await screen.findByRole("option", { name: "Objectives (3)" })).toBeInTheDocument()
    expect(screen.getByRole("option", { name: "Measures (2)" })).toBeInTheDocument()
    expect(screen.queryByRole("option", { name: /Targets/ })).not.toBeInTheDocument()
  })

  it("reports the kind that was picked", async () => {
    const onKind = vi.fn()
    render(<KindFilter counts={{ objective: 3, measure: 2 }} kind="all" onKind={onKind} />)
    await userEvent.click(screen.getByRole("combobox", { name: "Filter by type" }))
    await userEvent.click(await screen.findByRole("option", { name: "Measures (2)" }))
    expect(onKind).toHaveBeenLastCalledWith("measure")
  })

  it("is already there for a single kind, so a selection adds no line above the list", () => {
    render(<KindFilter counts={{ measure: 4 }} kind="all" onKind={vi.fn()} />)
    expect(screen.getByRole("combobox", { name: "Filter by type" })).toBeInTheDocument()
  })

  it("shows nothing for an empty list, except what is passed in", () => {
    const { container, rerender } = render(<KindFilter counts={{}} kind="all" onKind={vi.fn()} />)
    expect(container).toBeEmptyDOMElement()
    rerender(
      <KindFilter counts={{}} kind="all" onKind={vi.fn()}>
        <span>Show 12 headings</span>
      </KindFilter>,
    )
    expect(screen.getByText("Show 12 headings")).toBeInTheDocument()
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
  })
})

describe("KindFilter with a kind already chosen", () => {
  it("stays, even if only one kind is left, so the choice can be undone", () => {
    render(<KindFilter counts={{ objective: 4 }} kind="measure" onKind={vi.fn()} />)
    expect(screen.getByRole("combobox", { name: "Filter by type" })).toBeInTheDocument()
  })
})
