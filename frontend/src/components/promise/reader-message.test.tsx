import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { REVIEW_KEY } from "@/api/client"
import { json, META, renderSite, stubApi, tracked } from "@/test/site"

vi.mock("@/lib/spam-check", () => ({ solve: async () => "solved" }))

const promise = tracked(5, "Fasor telepítése", {})
const waiting = { id: 7, created_at: "2026-12-24T10:00:00Z", kind: "source", url: "https://x.hu/a?b=1", note: "<b>Kész</b>", promise_id: 5, promise_title: "Fasor telepítése" }

/** The site's API, with the readers' messages answered by `answer`. */
function stub(answer: (request: Request) => Response | Promise<Response>, meta: object = { ...META, reader_messages: true }) {
  stubApi(meta, [promise])
  const rest = globalThis.fetch as (request: Request) => Promise<Response>
  const sent: { method: string; path: string; body?: unknown }[] = []
  vi.stubGlobal("fetch", async (request: Request) => {
    const { pathname } = new URL(request.url)
    if (!pathname.startsWith("/api/reader-messages")) return rest(request)
    if (pathname.endsWith("/challenge")) return json({})
    sent.push({ method: request.method, path: pathname, body: request.method === "POST" ? await request.clone().json() : undefined })
    return answer(request)
  })
  return sent
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("paper-trail:intro-seen", "1")
})

describe("what readers can send from a promise's page", () => {
  it("sends a source and says thank you", async () => {
    const sent = stub(() => json({ ok: true }, 201))
    const user = userEvent.setup()
    renderSite("/promises/5")
    await user.click(await screen.findByRole("button", { name: "Suggest a source" }))
    const form = within(await screen.findByRole("dialog", { name: "Suggest a source" }))
    await user.click(form.getByRole("button", { name: "Send" }))
    expect(sent).toEqual([]) // no link yet
    await user.type(form.getByRole("textbox", { name: "Link" }), "https://x.hu/a")
    await user.click(form.getByRole("button", { name: "Send" }))
    const thanks = within(await screen.findByRole("dialog", { name: "Thank you." }))
    expect(sent).toEqual([{ method: "POST", path: "/api/reader-messages", body: { promise_id: 5, kind: "source", url: "https://x.hu/a", note: null, altcha: "solved" } }])
    expect(thanks.getAllByRole("button", { name: "Back to the promise" })[0]).toHaveFocus()
  })

  it("keeps what was typed when it is closed or can't be sent, and says what to do", async () => {
    const answers = [() => Promise.reject(new TypeError("offline")), () => json({ detail: "spam" }, 400), () => json({ detail: "full" }, 409), () => json({ detail: [] }, 422)]
    stub(() => answers.shift()!())
    const user = userEvent.setup()
    renderSite("/promises/5")
    await user.click(await screen.findByRole("button", { name: "Something’s wrong" }))
    const words = () => screen.findByRole("textbox", { name: "What’s wrong?" })
    await user.type(await words(), "Másik utca")
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await user.click(screen.getByRole("button", { name: "Something’s wrong" }))
    expect(await words()).toHaveValue("Másik utca")
    for (const says of [/Check your connection/, /against spam/, /a lot of messages/, /Check the link/]) {
      await user.click(screen.getByRole("button", { name: "Send" }))
      await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(says))
      expect(await words()).toHaveValue("Másik utca")
    }
    await user.type(await words(), "!")
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("isn't there while the server takes no messages", async () => {
    stub(() => json([]), META)
    renderSite("/promises/5")
    await screen.findByRole("button", { name: "Cite" })
    expect(screen.queryByRole("button", { name: "Suggest a source" })).toBeNull()
  })
})

describe("what a reviewer sees of it", () => {
  it("lists the messages as plain text and deletes one that is dealt with", async () => {
    localStorage.setItem(REVIEW_KEY, "k")
    let list = [waiting]
    const sent = stub((request) => {
      if (request.method === "DELETE") list = []
      return json(request.method === "DELETE" ? { ok: true } : list)
    })
    const user = userEvent.setup()
    renderSite("/review")
    await user.click(await screen.findByRole("button", { name: "From readers 1" }))
    const sheet = within(await screen.findByRole("dialog", { name: "From readers" }))
    expect(sheet.getByText("<b>Kész</b>")).toBeInTheDocument()
    const link = sheet.getByRole("link", { name: /https:\/\/x\.hu\/a\?b=1/ })
    expect(link).toHaveAttribute("rel", "noopener noreferrer nofollow")
    expect(sheet.getByRole("link", { name: "Fasor telepítése" })).toHaveAttribute("href", "/promises/5")
    await user.click(sheet.getByRole("button", { name: "Done, delete it" }))
    expect(await sheet.findByText("Nothing is waiting.")).toBeInTheDocument()
    expect(sent).toContainEqual({ method: "DELETE", path: "/api/reader-messages/7", body: undefined })
  })

  it("hides them again when the review key is taken away", async () => {
    localStorage.setItem(REVIEW_KEY, "k")
    stub(() => json([waiting]), { ...META, reader_messages: true, review_required: true })
    const user = userEvent.setup()
    renderSite("/review")
    await screen.findByRole("button", { name: "From readers 1" })
    await user.click(screen.getByRole("button", { name: "Settings" }))
    await user.clear(await screen.findByLabelText("Review key"))
    await user.click(screen.getByRole("button", { name: /^Save/ }))
    await waitFor(() => expect(screen.queryByText(/From readers/)).toBeNull())
  })

  it("says so when they can't be loaded, and tries again", async () => {
    localStorage.setItem(REVIEW_KEY, "k")
    const answers = [json({ detail: "no" }, 500), json([waiting])]
    stub(() => answers.shift()!)
    const user = userEvent.setup()
    renderSite("/review")
    await user.click(await screen.findByRole("button", { name: "From readers: try again" }))
    expect(await screen.findByRole("button", { name: "From readers 1" })).toBeInTheDocument()
  })

  it("asks for nothing without a review key", async () => {
    const sent = stub(() => json([waiting]))
    renderSite("/review")
    await screen.findByRole("radiogroup", { name: "Review stages" })
    expect(screen.queryByRole("button", { name: /From readers/ })).toBeNull()
    expect(sent).toEqual([])
  })
})
