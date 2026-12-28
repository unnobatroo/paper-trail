import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { json, META, renderSite, stubApi, tracked } from "@/test/site"

vi.mock("@/lib/spam-check", () => ({ solve: async () => "solved" }))

const promise = tracked(5, "Fasor telepítése", {})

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
    expect(form.getByRole("button", { name: "Cancel" })).toBeEnabled()
    expect(form.queryByRole("button", { name: "Close" })).toBeNull()
    await user.click(form.getByRole("button", { name: "Send" }))
    expect(sent).toEqual([]) // no link yet
    await user.type(form.getByRole("textbox", { name: "Link" }), "https://x.hu/a")
    await user.click(form.getByRole("button", { name: "Send" }))
    const thanks = within(await screen.findByRole("dialog", { name: "Thank you." }))
    expect(sent).toEqual([{ method: "POST", path: "/api/reader-messages", body: { promise_id: 5, kind: "source", url: "https://x.hu/a", note: null, altcha: "solved" } }])
    expect(thanks.getAllByRole("button", { name: "Close" })[0]).toHaveFocus()
  })

  it("keeps what was typed when it is closed or can't be sent, and says what to do", async () => {
    const answers = [() => Promise.reject(new TypeError("offline")), () => json({ detail: "spam" }, 400), () => json({ detail: "full" }, 409), () => json({ detail: [] }, 422)]
    stub(() => answers.shift()!())
    const user = userEvent.setup()
    renderSite("/promises/5")
    await user.click(await screen.findByRole("button", { name: "Report a mistake" }))
    const words = () => screen.findByRole("textbox", { name: "What’s wrong?" })
    await user.type(await words(), "Másik utca")
    await user.keyboard("{Escape}")
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await user.click(screen.getByRole("button", { name: "Report a mistake" }))
    expect(await words()).toHaveValue("Másik utca")
    for (const says of [/Check your connection/, /spam check/, /Too many messages/, /Check the link/]) {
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
    await screen.findByRole("button", { name: "Copy citation" })
    expect(screen.queryByRole("button", { name: "Suggest a source" })).toBeNull()
  })
})
