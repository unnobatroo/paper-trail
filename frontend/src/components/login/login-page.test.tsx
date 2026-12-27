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
  stubApi()
  const api = globalThis.fetch
  vi.stubGlobal("fetch", async (input: Request) => {
    if (input.url.endsWith("/api/logout")) return new Response(null, { status: working ? 204 : 500 })
    if (!input.url.endsWith("/api/login")) return api(input)
    const { name, password } = await input.json()
    return name === "anna" && password === "right" ? new Response(null, { status: 204 }) : json({ detail: "That doesn’t match." }, 401)
  })
})

it("logs in only when the server says so, goes on to the review, and logs out again", async () => {
  const user = userEvent.setup()
  renderSite("/login")
  await user.click(await screen.findByRole("button", { name: "Forgot password?" }))
  expect(await screen.findByText("Ask Jalol for a new one.")).toBeInTheDocument()
  await user.keyboard("{Escape}")
  await user.type(await screen.findByLabelText("Name"), "anna")
  await user.type(screen.getByLabelText("Password"), "wrong{Enter}")
  expect(await screen.findByRole("alert")).toHaveTextContent("That doesn’t match.")
  expect(localStorage.getItem(ACCOUNT)).toBeNull()

  await user.clear(screen.getByLabelText("Password"))
  expect(screen.queryByRole("alert")).toBeNull()
  await user.type(screen.getByLabelText("Password"), "right{Enter}")
  expect(await screen.findByRole("radiogroup", { name: "Review stages" })).toBeInTheDocument()
  expect(localStorage.getItem(ACCOUNT)).toBe("anna")

  const logOut = async () => {
    await user.click(screen.getByRole("button", { name: "Your account" }))
    await user.click(await screen.findByRole("button", { name: "Log out" }))
  }
  // nobody is told they are out while the server still lets them in
  working = false
  await logOut()
  expect(localStorage.getItem(ACCOUNT)).toBe("anna")
  await user.keyboard("{Escape}")
  working = true
  await logOut()
  await waitFor(() => expect(localStorage.getItem(ACCOUNT)).toBeNull())
  expect(await screen.findByText(/^Read-only until you log in/)).toBeInTheDocument()
})
