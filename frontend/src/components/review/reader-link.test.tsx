import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { REVIEW_KEY } from "@/api/client"
import { json, META, renderSite, stubApi, tracked } from "@/test/site"

const waiting = { id: 7, created_at: "2026-12-24T10:00:00Z", kind: "source", url: "https://x.hu/a", note: null, promise_id: 5, promise_title: "Fasor telepítése" }
const PASSAGES = ["<!-- page 2 -->\n120 fát ültettek.", "Második.", "Harmadik.", "Negyedik.", "Ötödik."]
const page = { url: "https://www.x.hu/a", title: "Új fák", published_on: "2026-05-04", publisher: "x.hu", official: false, passages: PASSAGES, passage_count: 5, already: null }

/** The site with one message, whose link is read and added as told. */
function stub({ read = () => json(page), add = () => json({ link_id: 9 }, 201) }: { read?: () => Response | Promise<Response>; add?: () => Response | Promise<Response> } = {}) {
  stubApi({ ...META, reader_messages: true }, [tracked(5, "Fasor telepítése", {})])
  const rest = globalThis.fetch as (request: Request) => Promise<Response>
  let list = [waiting]
  const sent: { path: string; body?: unknown }[] = []
  vi.stubGlobal("fetch", async (request: Request) => {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith("/api/reader-messages")) return rest(request)
    if (request.method === "GET") return json(list)
    const adding = pathname.endsWith("/add")
    sent.push({ path: pathname, body: adding ? await request.clone().json() : undefined })
    if (!adding) return read()
    const answer = await add()
    if (answer.ok) list = []
    return answer
  })
  return sent
}

async function open() {
  const user = userEvent.setup()
  renderSite("/review")
  await user.click(await screen.findByRole("button", { name: "From readers 1" }))
  return { user, sheet: within(await screen.findByRole("dialog", { name: "From readers" })) }
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("paper-trail:intro-seen", "1")
  localStorage.setItem(REVIEW_KEY, "k")
})

describe("adding a reader's link as a source", () => {
  it("shows the page, asks for a passage and what it shows, and adds it", async () => {
    const sent = stub()
    const { user, sheet } = await open()
    await user.click(sheet.getByRole("button", { name: "Read this page" }))
    expect(await sheet.findByRole("heading", { name: "Új fák" })).toBeInTheDocument()
    expect(sheet.getByText("x.hu · 4 May 2026")).toBeInTheDocument()
    expect(sheet.getByText("Not an official site")).toBeInTheDocument()
    for (const radio of sheet.getAllByRole("radio")) expect(radio).not.toBeChecked()

    const button = sheet.getByRole("button", { name: "Add as a source" })
    expect(button).toHaveAccessibleDescription("First pick a passage and say how it relates.")
    await user.click(button)
    await user.click(sheet.getByRole("radio", { name: "120 fát ültettek." }))
    expect(button).toHaveAccessibleDescription("First say how it relates.")
    expect(sheet.queryByRole("radio", { name: "Unrelated" })).toBeNull()
    await user.click(sheet.getByRole("radio", { name: "Supporting" }))
    expect(sent).toHaveLength(1) // read, and nothing added yet
    await user.click(button)

    // the passage as the page has it, not as it is shown
    await waitFor(() => expect(sent[1]).toEqual({ path: "/api/reader-messages/7/add", body: { passage: PASSAGES[0], relationship: "supporting" } }))
    expect(await sheet.findByText("Nothing is waiting.")).toBeInTheDocument()
    expect(sheet.getByRole("heading", { name: "From readers" })).toHaveFocus()
    // with the keyboard: the toast drags with the pointer, which jsdom doesn't know
    ;(await screen.findByRole("button", { name: "Open the promise" })).focus()
    await user.keyboard("{Enter}")
    expect(await screen.findByRole("heading", { level: 1, name: /Fasor telepítése/ })).toBeInTheDocument()
  })

  it("shows a few passages at a time", async () => {
    stub()
    const { user, sheet } = await open()
    await user.click(sheet.getByRole("button", { name: "Read this page" }))
    await user.click(await sheet.findByRole("button", { name: "Show more" }))
    await waitFor(() => expect(sheet.getByRole("radio", { name: "Ötödik." })).toHaveFocus())
    expect(sheet.getByRole("radio", { name: "Ötödik." })).not.toBeChecked()
    expect(sheet.queryByRole("button", { name: "Show more" })).toBeNull()
  })

  it("says that it is reading, and can't be pressed twice", async () => {
    let answer: (response: Response) => void = () => {}
    const sent = stub({ read: () => new Promise((resolve) => { answer = resolve }) })
    const { user, sheet } = await open()
    await user.click(sheet.getByRole("button", { name: "Read this page" }))
    const reading = await sheet.findByRole("button", { name: "Reading…" })
    expect(sheet.getByText("This can take up to 20 seconds.")).toBeInTheDocument()
    await user.click(reading)
    expect(sent).toHaveLength(1)
    answer(json({ detail: "The site can't be reached." }, 422))
    expect(await sheet.findByRole("alert")).toHaveTextContent("The site can't be reached.")
    // nothing is lost by it
    expect(sheet.getByRole("link", { name: /https:\/\/x\.hu\/a/ })).toBeInTheDocument()
    expect(sheet.getByRole("button", { name: "Read it again" })).toBeEnabled()
  })

  it.each([
    ["unreviewed", false, /waiting to be judged/, "Judge it", "/review?stage=review&match=3"],
    ["accepted", true, /already a source/, "Open the promise", "/promises/5"],
    // confirmed as unrelated
    ["accepted", false, /turned it down/, "Open the promise", "/promises/5"],
    ["rejected", false, /turned it down/, "Open the promise", "/promises/5"],
  ])("goes to a page that is known already (%s, a source: %s)", async (review_status, is_source, said, name, href) => {
    stub({ read: () => json({ ...page, already: { link_id: 3, review_status, is_source } }) })
    const { user, sheet } = await open()
    await user.click(sheet.getByRole("button", { name: "Read this page" }))
    expect(await sheet.findByRole("link", { name })).toHaveAttribute("href", href)
    expect(sheet.getByText(said)).toBeInTheDocument()
    expect(sheet.queryByRole("button", { name: "Add as a source" })).toBeNull()
  })

  it("keeps the message while it is being added, and when that fails without a word", async () => {
    let answer: (response: Response) => void = () => {}
    const sent = stub({ add: () => new Promise((resolve) => { answer = resolve }) })
    const { user, sheet } = await open()
    await user.click(sheet.getByRole("button", { name: "Read this page" }))
    await user.click(await sheet.findByRole("radio", { name: "Második." }))
    await user.click(sheet.getByRole("radio", { name: "Budget" }))
    await user.click(sheet.getByRole("button", { name: "Add as a source" }))
    await sheet.findByRole("button", { name: "Adding…" })
    await user.click(sheet.getByRole("button", { name: "Read it again" }))
    await user.click(sheet.getByRole("button", { name: "Done, delete it" }))
    expect(sent).toHaveLength(2) // read, and added once
    answer(new Response(null, { status: 504, headers: { "Content-Length": "0" } }))
    expect(await sheet.findByRole("alert")).toHaveTextContent("Something went wrong")
    expect(sheet.getByRole("button", { name: "Done, delete it" })).toBeEnabled()
  })

  it("leads to the promise when someone else was faster", async () => {
    stub({ add: () => json({ detail: "This page is already a source." }, 409) })
    const { user, sheet } = await open()
    await user.click(sheet.getByRole("button", { name: "Read this page" }))
    await user.click(await sheet.findByRole("radio", { name: "Második." }))
    await user.click(sheet.getByRole("radio", { name: "Budget" }))
    await user.click(sheet.getByRole("button", { name: "Add as a source" }))
    expect(await sheet.findByRole("alert")).toHaveTextContent("already a source")
    expect(sheet.getByRole("link", { name: "Open the promise" })).toHaveAttribute("href", "/promises/5")
    expect(sheet.getByRole("radio", { name: "Második." })).toBeChecked()
  })
})
