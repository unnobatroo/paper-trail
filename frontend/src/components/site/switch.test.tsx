import { useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"

import { Switch } from "@/components/site/switch"

const STEPS = [{ key: "judge", label: "Judge", count: 121 }, { key: "checked", label: "Checked", count: 73 }]

function Steps({ first = "checked" }: { first?: string }) {
  const [step, setStep] = useState(first)
  return <Switch label="Steps" choices={STEPS} value={step} onChange={setStep} />
}

/** A row this wide, whose words need `full` pixels, or `names` without their numbers. */
const room = (width: number, full: number, names: number) => {
  vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width)
  vi.spyOn(HTMLElement.prototype, "offsetParent", "get").mockImplementation(function (this: Element) { return this.parentElement })
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: Element) {
    return this.parentElement?.querySelector(".sr-only") ? names : full
  })
}

afterEach(() => vi.restoreAllMocks())

it("leaves out the others' numbers where they don't fit, but says them", () => {
  room(500, 600, 450)
  render(<Steps />)
  expect(screen.getByRole("radio", { name: "Judge 121" })).toBeInTheDocument()
  expect(screen.getByText("121")).toHaveClass("sr-only")
  expect(screen.getByText("73")).not.toHaveClass("sr-only")
})

it("is a menu where the names don't fit either", async () => {
  room(300, 600, 450)
  render(<Steps />)
  expect(screen.queryByRole("radiogroup")).toBeNull()
  await userEvent.click(screen.getByRole("combobox", { name: "Steps: Checked 73" }))
  await userEvent.click(await screen.findByRole("option", { name: /^Judge ?121$/ }))
  expect(screen.getByRole("combobox", { name: "Steps: Judge 121", hidden: true })).toBeInTheDocument()
})

it("is a menu too when none of them is on", () => {
  room(300, 600, 450)
  render(<Steps first="all" />)
  expect(screen.getByRole("combobox", { name: "Steps" })).toHaveTextContent("Steps")
})
