import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, expect, it, vi } from "vitest"

import { ACCOUNT } from "@/api/client"
import { json, renderSite, stubApi } from "@/test/site"

let working = true
beforeEach(() => {
  working = true
  localStorage.clear()
  localStorage.setItem("paper-trail:intro-seen", "1")
  // a window with room for the whole menu bar
  const small = window.matchMedia
  vi.stubGlobal("matchMedia", (query: string) => ({ ...small(query), matches: query.includes("min-width") }))
  stubApi()
  const api = globalThis.fetch
  vi.stubGlobal("fetch", async (input: Request) => {
    if (input.url.endsWith("/api/logout")) return new Response(null, { status: working ? 204 : 500 })
    if (!input.url.endsWith("/api/login")) return api(input)
    const { name, password } = await input.json()
    return name === "Anna Kis" && password === "right" ? new Response(null, { status: 204 }) : json({ detail: "That doesn’t match." }, 401)
  })
})

it("logs in only when the server says so, goes on to every promise, and logs out again", async () => {
  const user = userEvent.setup()
  renderSite("/login")
  // the address opens the card over the list
  expect(await screen.findByRole("dialog", { name: "Log in" })).toBeInTheDocument()
  await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus())
  await user.click(screen.getByRole("button", { name: "Forgot password?" }))
  expect(await screen.findByText("Ask Jalol for a new one.")).toBeInTheDocument()
  await user.type(await screen.findByLabelText("Name"), "Anna")
  await user.type(screen.getByLabelText("Surname"), "Kis")
  await user.click(screen.getByRole("button", { name: "Show password" }))
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text")
  await user.click(screen.getByRole("button", { name: "Hide password" }))
  expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password")
  await user.type(screen.getByLabelText("Password"), "wrong{Enter}")
  expect(await screen.findByRole("alert")).toHaveTextContent("That doesn’t match.")
  expect(localStorage.getItem(ACCOUNT)).toBeNull()

  await user.clear(screen.getByLabelText("Password"))
  expect(screen.queryByRole("alert")).toBeNull()
  await user.type(screen.getByLabelText("Password"), "right{Enter}")
  expect(await screen.findByRole("radiogroup", { name: "Review stages" })).toBeInTheDocument()
  expect(localStorage.getItem(ACCOUNT)).toBe("Anna Kis")

  const logOut = async () => {
    await user.click(await screen.findByRole("button", { name: "Log out" }))
  }
  // nobody is told they are out while the server still lets them in
  working = false
  await logOut()
  expect(localStorage.getItem(ACCOUNT)).toBe("Anna Kis")
  working = true
  await logOut()
  await waitFor(() => expect(localStorage.getItem(ACCOUNT)).toBeNull())
  await waitFor(() => expect(screen.getByRole("button", { name: "Log in to review" })).toHaveFocus())
  expect(screen.queryByRole("radiogroup", { name: "Review stages" })).toBeNull()
})

it("goes on to where the login was asked for", async () => {
  const user = userEvent.setup()
  renderSite("/review?stage=done")
  await user.click(await screen.findByRole("button", { name: "Menu" }))
  await user.click(await screen.findByRole("link", { name: "Log in" }))
  await user.type(await screen.findByLabelText("Name"), "Anna")
  await user.type(screen.getByLabelText("Surname"), "Kis")
  await user.type(screen.getByLabelText("Password"), "right{Enter}")
  expect(await screen.findByRole("radio", { name: /^Checked/, checked: true })).toBeInTheDocument()
})

it("says that logging out failed", async () => {
  localStorage.setItem(ACCOUNT, "anna")
  working = false
  const user = userEvent.setup()
  renderSite("/promises")
  await user.click(await screen.findByRole("button", { name: "Log out" }))
  expect(await screen.findByText("Couldn’t log out. Try again.")).toBeInTheDocument()
  expect(localStorage.getItem(ACCOUNT)).toBe("anna")
})
