import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, expect, it, vi } from "vitest"

import { renderSite, stubApi, tracked } from "@/test/site"

const row = () => screen.findByRole("link", { name: /Fasor telepítése/ })
const title = () => screen.findByRole("heading", { name: "Fasor telepítése", level: 1 })
const scrollTo = (y: number) => act(() => {
  window.scrollY = y
  window.dispatchEvent(new Event("scroll"))
})

beforeEach(() => {
  window.scrollY = 0
  vi.stubGlobal("scrollTo", (_: number, y: number) => { window.scrollY = y })
  stubApi(undefined, [tracked(5, "Fasor telepítése", {})])
})

it("returns to the place in the list with Back and with the page's own way back, and starts at the top from the menu", async () => {
  const back = renderSite("/promises")
  await row()
  scrollTo(900)
  await userEvent.click(await row())
  await title()
  expect(window.scrollY).toBe(0)
  act(() => back())
  await waitFor(() => expect(window.scrollY).toBe(900))

  await userEvent.click(await row())
  await title()
  await userEvent.keyboard("{Escape}")
  await waitFor(() => expect(window.scrollY).toBe(900))

  scrollTo(900)
  await userEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "How it works" }))
  await screen.findByRole("heading", { name: "How it works", level: 1 })
  expect(window.scrollY).toBe(0)
})
