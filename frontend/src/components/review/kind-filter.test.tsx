import { useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { KindFilter } from "@/components/review/kind-filter"

const COUNTS = { objective: 3, measure: 2, target: 1 }

function Filter({ counts = COUNTS, first = [] }: { counts?: Record<string, number>; first?: string[] }) {
  const [kinds, setKinds] = useState(first)
  return <KindFilter counts={counts} kinds={kinds} onKinds={setKinds} />
}

const pill = (name: string) => screen.getByRole("combobox", { name: `Filter by type: ${name}`, hidden: true })
const option = (name: RegExp) => screen.findByRole("option", { name })

describe("KindFilter", () => {
  it("lists each kind that has rows, with its count, and the total", async () => {
    render(<Filter counts={{ objective: 3, measure: 2 }} />)
    await userEvent.click(pill("All types"))
    expect(await option(/^All types ?5$/)).toHaveAttribute("aria-selected", "true")
    expect(await option(/^Objectives ?3$/)).toHaveAttribute("aria-selected", "false")
    expect(await option(/^Measures ?2$/)).toBeInTheDocument()
    expect(screen.queryByRole("option", { name: /Targets/ })).not.toBeInTheDocument()
  })

  it("takes several, stays open for them, and lets them all go", async () => {
    render(<Filter />)
    await userEvent.click(pill("All types"))
    await userEvent.click(await option(/^Measures/))
    expect(pill("Measures")).toHaveTextContent("Measures")
    await userEvent.click(await option(/^Targets/))
    expect(pill("Targets, Measures")).toHaveTextContent("2 types")
    expect(await option(/^All types/)).toHaveAttribute("aria-selected", "false")
    await userEvent.click(await option(/^Targets/))
    expect(pill("Measures")).toBeInTheDocument()
    await userEvent.click(await option(/^All types/))
    expect(pill("All types")).toBeInTheDocument()
  })

  it("takes every kind for all of them", async () => {
    render(<Filter first={["objective", "measure"]} />)
    await userEvent.click(pill("Objectives, Measures"))
    await userEvent.click(await option(/^Targets/))
    expect(pill("All types")).toBeInTheDocument()
  })

  it("shows nothing for an empty list", () => {
    const { container } = render(<Filter counts={{}} />)
    expect(container).toBeEmptyDOMElement()
  })

  it("says what is picked, even if only another kind is left, so it can be undone", () => {
    render(<Filter counts={{ objective: 4 }} first={["measure"]} />)
    expect(pill("Measures")).toHaveTextContent("Measures")
  })
})
