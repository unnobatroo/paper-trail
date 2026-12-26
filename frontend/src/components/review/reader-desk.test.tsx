import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { REVIEW_KEY, type Schemas } from "@/api/client"
import { json, META, renderSite, stubApi, tracked } from "@/test/site"

type Message = Schemas["ReaderMessageView"]
type Answer = Response | Promise<Response>

const TREES: Message = { id: 7, created_at: "2026-12-24T10:00:00Z", kind: "source", url: "https://x.hu/a", note: "<b>Kész</b>", promise_id: 5, promise_title: "Fasor telepítése" }
const YEAR: Message = { id: 8, created_at: "2026-12-23T10:00:00Z", kind: "problem", url: null, note: "Rossz évszám.", promise_id: 6, promise_title: "Napelemek a tetőkön" }
const SOLAR: Message = { ...YEAR, id: 9, created_at: "2026-12-22T10:00:00Z", kind: "source", url: "https://y.hu/b", note: null }
const PASSAGES = ["<!-- page 2 -->\n120 fát ültettek.", "Második.", "Harmadik.", "Negyedik.", "Ötödik.", "Hatodik."]
const PAGE: Schemas["ReaderLinkView"] = { url: "https://www.x.hu/a", title: "Új fák", published_on: "2026-05-04", publisher: "x.hu", official: false, passages: PASSAGES, passage_count: 52, already: null }

/** The site with these messages, their links read and added as told. Gives what was sent. */
function stub(messages: Message[], { list, read = () => json(PAGE), add = () => json({ link_id: 9 }, 201), meta = {} }: { list?: () => Answer; read?: (id: number) => Answer; add?: () => Answer; meta?: object } = {}) {
  stubApi({ ...META, reader_messages: true, ...meta }, [tracked(5, "Fasor telepítése", {}), tracked(6, "Napelemek a tetőkön", {})])
  const rest = globalThis.fetch as (request: Request) => Promise<Response>
  let waiting = messages
  const sent: { method: string; path: string; body?: unknown }[] = []
  vi.stubGlobal("fetch", async (request: Request) => {
    const { method } = request
    const path = new URL(request.url).pathname
    if (!path.startsWith("/api/reader-messages")) return rest(request)
    if (method === "GET") return list ? list() : json(waiting)
    const id = Number(path.split("/")[3])
    sent.push({ method, path, body: path.endsWith("/add") ? await request.clone().json() : undefined })
    if (path.endsWith("/read")) return read(id)
    const answer = method === "DELETE" ? json({ ok: true }) : await add()
    if (answer.ok) waiting = waiting.filter((m) => m.id !== id)
    return answer
  })
  return sent
}

function later() {
  let answer: (response: Response) => void = () => {}
  const promise = new Promise<Response>((resolve) => { answer = resolve })
  return { promise, answer: (response: Response) => answer(response) }
}

const onDesk = (name: string | RegExp) => screen.findByRole("heading", { level: 3, name })
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const open = async (messages: Message[], how?: Parameters<typeof stub>[1], address = "/review?stage=readers") => {
  const sent = stub(messages, how)
  renderSite(address)
  return { user: userEvent.setup(), sent }
}

/** With the page read, a passage marked and its relationship given. */
async function pick(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole("button", { name: "Read this page" }))
  await user.click(await screen.findByRole("radio", { name: "Második." }))
  await user.click(screen.getByRole("radio", { name: /^Budget/ }))
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem("paper-trail:intro-seen", "1")
  localStorage.setItem(REVIEW_KEY, "k")
})

describe("the messages from readers", () => {
  it("are listed by kind, as plain text, and the next one follows a deleted one", async () => {
    const { user, sent } = await open([YEAR, TREES, SOLAR])
    await onDesk("Fasor telepítése")
    expect(document.title).toMatch(/^From readers/)
    const list = screen.getByRole("region", { name: /Suggests a source\s*2\s*messages/ })
    expect(within(list).getAllByRole("listitem")).toHaveLength(2)
    expect(within(list).getByText("<b>Kész</b>")).toBeInTheDocument()
    expect(within(screen.getByRole("region", { name: /Something’s wrong\s*1\s*message/ })).getByText("Rossz évszám.")).toBeInTheDocument()

    await user.click(button("Done, delete it"))
    await waitFor(() => expect(sent).toEqual([{ method: "DELETE", path: "/api/reader-messages/7", body: undefined }]))
    // the other source, though the wrong year is newer
    await waitFor(async () => expect(await onDesk("Napelemek a tetőkön")).toHaveFocus())
    expect(button("Read this page")).toBeEnabled()
    expect(screen.getByRole("radio", { name: /^From readers 2/ })).toBeChecked()
  })

  it("leave the step empty after the last one", async () => {
    const { user } = await open([YEAR])
    expect(await screen.findByRole("link", { name: "Open the promise" })).toHaveAttribute("href", "/promises/6")
    await user.click(button("Done, delete it"))
    expect(await screen.findByRole("heading", { name: "Nothing is waiting." })).toBeInTheDocument()
  })

  it("are walked with j and k, also into a folded kind", async () => {
    const { user } = await open([TREES, SOLAR, YEAR])
    await onDesk("Fasor telepítése")
    const kind = button(/Suggests a source/)
    const wrong = button(/Something’s wrong/)
    await user.click(kind)
    await user.click(wrong)
    expect(kind).toHaveAttribute("aria-expanded", "false")
    await user.keyboard("j")
    // the next one of the same kind
    await waitFor(() => expect(kind).toHaveAttribute("aria-expanded", "true"))
    expect(wrong).toHaveAttribute("aria-expanded", "false")
    await user.keyboard("j")
    await waitFor(() => expect(wrong).toHaveAttribute("aria-expanded", "true"))
    expect(screen.queryByRole("button", { name: "Read this page" })).toBeNull()
    await user.keyboard("kk")
    await onDesk("Fasor telepítése")
  })

  it("are searched by their own words, and all are still counted", async () => {
    const { user } = await open([TREES, YEAR])
    await onDesk("Fasor telepítése")
    await user.type(screen.getByRole("searchbox", { name: "Search messages" }), "evszam")
    await onDesk("Napelemek a tetőkön")
    expect(screen.queryByRole("region", { name: /Suggests a source\s*\d/ })).toBeNull()
    expect(screen.getByRole("radio", { name: /^From readers 2/ })).toBeInTheDocument()
    await user.type(screen.getByRole("searchbox", { name: "Search messages" }), "zzz")
    expect(await screen.findByText("No message matches your search.")).toBeInTheDocument()
    const field = screen.getByRole("searchbox", { name: "Search messages" })
    expect(field).toHaveFocus()
    await user.click(button("Clear the search"))
    expect(field).toHaveValue("")
    await user.type(field, "zzz{Escape}")
    expect(field).toHaveValue("")
    expect(field).toHaveFocus()
    await onDesk("Fasor telepítése")
  })

  it("say so when they can't be loaded, and can be tried again", async () => {
    const answers = [json({ detail: "no" }, 500), json([TREES])]
    const { user } = await open([], { list: () => answers.shift()! })
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn’t load this.")
    await user.click(button("Try again"))
    await onDesk("Fasor telepítése")
  })

  it("go with the review key", async () => {
    const { user } = await open([TREES], { meta: { review_required: true } })
    await onDesk("Fasor telepítése")
    await user.click(button("Settings"))
    await user.clear(await screen.findByLabelText("Review key"))
    await user.click(button(/^Save/))
    await user.keyboard("{Escape}")
    expect(await screen.findByRole("heading", { name: "This needs the review key." })).toBeInTheDocument()
    expect(screen.queryByText("Fasor telepítése")).toBeNull()
    expect(screen.queryByRole("radio", { name: /^From readers/ })).toBeNull()
  })

  it("aren't shown with a wrong key", async () => {
    let asked = 0
    const list = () => { asked++; return json({ detail: "no" }, 403) }
    await open([], { list })
    expect(await screen.findByRole("heading", { name: "This needs the review key." })).toBeInTheDocument()
    expect(asked).toBe(1)
  })

  it("aren't asked for without a key", async () => {
    localStorage.removeItem(REVIEW_KEY)
    let asked = 0
    await open([], { list: () => { asked++; return json([]) } }, "/review")
    await screen.findByRole("radiogroup", { name: "Review stages" })
    expect(screen.queryByRole("radio", { name: /^From readers/ })).toBeNull()
    expect(asked).toBe(0)
  })

  it.each([[[TREES], 1], [[], 0]])("are still there when readers can't send any more, as long as some wait (%#)", async (messages, tabs) => {
    await open(messages, { meta: { reader_messages: false } }, "/review")
    await screen.findByRole("radio", { name: /^Judge/ })
    await waitFor(() => expect(screen.queryAllByRole("radio", { name: /^From readers/ })).toHaveLength(tabs))
  })

  it("can be about a promise that is gone", async () => {
    await open([{ ...TREES, promise_id: null }])
    await onDesk("Fasor telepítése")
    expect(screen.getByText(/no longer on the site/)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Read this page" })).toBeNull()
    expect(screen.queryByRole("link", { name: "Open the promise" })).toBeNull()
    expect(button("Done, delete it")).toBeEnabled()
  })
})

describe("a reader's link", () => {
  it("is read, marked, related to the promise and added", async () => {
    const { user, sent } = await open([TREES])
    ;(await screen.findByRole("button", { name: "Read this page" })).focus()
    await user.keyboard("{Enter}")
    const title = await onDesk("Új fák")
    await waitFor(() => expect(title.parentElement).toHaveFocus())
    expect(screen.getByText("The page is open. 6 passages to pick from.")).toHaveAttribute("role", "status")
    expect(screen.getByText("4 May 2026")).toBeInTheDocument()
    expect(screen.getByText("Not an official site")).toBeInTheDocument()

    const add = button("Add source")
    expect(add).toHaveAccessibleDescription("First mark a passage and say how it relates.")
    await user.click(add)
    await user.click(screen.getByRole("radio", { name: "120 fát ültettek." }))
    expect(add).toHaveAccessibleDescription("First say how it relates.")
    expect(screen.queryByRole("radio", { name: /^Unrelated/ })).toBeNull()
    await user.click(screen.getByRole("radio", { name: /^Supporting/ }))
    expect(sent).toHaveLength(1) // read, and nothing added yet
    await user.click(add)

    // the passage as the page has it, not as it is shown
    await waitFor(() => expect(sent[1]).toEqual({ method: "POST", path: "/api/reader-messages/7/add", body: { passage: PASSAGES[0], relationship: "supporting" } }))
    expect(await screen.findByRole("heading", { name: "Nothing is waiting." })).toBeInTheDocument()
    // with the keyboard: the toast drags with the pointer, which jsdom doesn't know
    ;(await screen.findByRole("button", { name: "Open the promise" })).focus()
    await user.keyboard("{Enter}")
    expect(await screen.findByRole("heading", { level: 1, name: /Fasor telepítése/ })).toBeInTheDocument()
  })

  it("shows a few passages at a time", async () => {
    const { user } = await open([TREES])
    await user.click(await screen.findByRole("button", { name: "Read this page" }))
    await user.click(await screen.findByRole("button", { name: "Show more" }))
    const next = screen.getByRole("radio", { name: "Hatodik." })
    expect(next).toHaveFocus()
    expect(next).not.toBeChecked()
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull()
    expect(screen.getByText(/the 6 likeliest of 52 passages/)).toBeInTheDocument()
  })

  it("says that it is being read, once, and why it can't be", async () => {
    const reading = later()
    const { user, sent } = await open([TREES], { read: () => reading.promise })
    await user.click(await screen.findByRole("button", { name: "Read this page" }))
    await user.click(await screen.findByRole("button", { name: "Reading…" }))
    expect(screen.getByText("This can take up to 20 seconds.")).toBeInTheDocument()
    expect(sent).toHaveLength(1)
    reading.answer(json({ detail: "The site can't be reached." }, 422))
    expect(await screen.findByRole("alert")).toHaveTextContent("The site can't be reached.")
    expect(screen.getByRole("link", { name: /^x\.hu\s*\/a/ })).toHaveAttribute("href", "https://x.hu/a")
    expect(button("Try again")).toBeEnabled()
  })

  it("moves nothing when it arrives after the reviewer went on, and is still there on the way back", async () => {
    const reading = later()
    const { user, sent } = await open([TREES, YEAR], { read: () => reading.promise })
    await user.click(await screen.findByRole("button", { name: "Read this page" }))
    await user.keyboard("j")
    await onDesk("Napelemek a tetőkön")
    const at = document.activeElement
    reading.answer(json(PAGE))
    await new Promise((done) => setTimeout(done, 50))
    expect(document.activeElement).toBe(at)
    expect(screen.queryByRole("heading", { name: "Új fák" })).toBeNull()
    await user.keyboard("k")
    await onDesk("Új fák")
    expect(sent).toHaveLength(1)
  })

  it.each([
    ["unreviewed", false, /waiting to be judged/, "Judge it", "/review?stage=review&match=3"],
    ["accepted", true, /already a source/, "Open the promise", "/promises/5"],
    // confirmed as unrelated
    ["accepted", false, /turned it down/, "Open the promise", "/promises/5"],
    ["rejected", false, /turned it down/, "Open the promise", "/promises/5"],
  ] as const)("goes to a page that is known already (%s, a source: %s)", async (review_status, is_source, says, name, href) => {
    const { user } = await open([TREES], { read: () => json({ ...PAGE, already: { link_id: 3, review_status, is_source } }) })
    await user.click(await screen.findByRole("button", { name: "Read this page" }))
    expect(await screen.findByRole("link", { name })).toHaveAttribute("href", href)
    expect(screen.getByText(says)).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Add source" })).toBeNull()
  })

  it("keeps the message while it is added, and when that fails without a word", async () => {
    const adding = later()
    const { user, sent } = await open([TREES], { add: () => adding.promise })
    await pick(user)
    await user.click(button("Add source"))
    await user.click(await screen.findByRole("button", { name: "Adding…" }))
    await user.click(button("Delete it"))
    expect(sent).toHaveLength(2) // read, and added once
    adding.answer(new Response(null, { status: 504, headers: { "Content-Length": "0" } }))
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong")
    expect(button("Delete it")).toBeEnabled()
    expect(screen.getByRole("radio", { name: "Második." })).toBeChecked()
  })

  it("tells of a source that wasn't added after the reviewer went on", async () => {
    const adding = later()
    const { user } = await open([TREES, YEAR], { add: () => adding.promise })
    await pick(user)
    await user.click(button("Add source"))
    await user.keyboard("j")
    await onDesk("Napelemek a tetőkön")
    adding.answer(json({ detail: "The site can't be reached." }, 422))
    expect(await screen.findByText(/“Fasor telepítése”: the source wasn’t added/)).toBeInTheDocument()
    await onDesk("Napelemek a tetőkön")
  })

  it("stays busy with a source while the reviewer looks at another message", async () => {
    const adding = later()
    const { user } = await open([TREES, YEAR], { add: () => adding.promise })
    await pick(user)
    await user.click(button("Add source"))
    await user.keyboard("j")
    await onDesk("Napelemek a tetőkön")
    await user.keyboard("k")
    await onDesk("Fasor telepítése")
    expect(button("Adding…")).toHaveAttribute("aria-disabled", "true")
    expect(button("Delete it")).toHaveAttribute("aria-disabled", "true")
    adding.answer(json({ link_id: 9 }, 201))
    await onDesk("Napelemek a tetőkön")
  })

  it("shows why a second read failed, not the page from before", async () => {
    let reads = 0
    const { user } = await open([TREES], {
      read: () => (++reads === 1 ? json(PAGE) : json({ detail: "unknown message 7" }, 404)),
      add: () => json({ detail: "Read the link again." }, 422),
    })
    await pick(user)
    await user.click(button("Add source"))
    await user.click(await screen.findByRole("button", { name: "Read it again" }))
    expect(await screen.findByText("Someone dealt with this message in the meantime.")).toBeInTheDocument()
    expect(screen.queryByRole("radio", { name: "Második." })).not.toBeInTheDocument()
    expect(button("Try again")).toBeInTheDocument()
  })

  it.each([
    [409, "Someone added this page in the meantime."],
    [404, "Someone dealt with this message in the meantime."],
    [422, "Read the link again."],
  ])("says what to do when it can't be added (%s)", async (status, says) => {
    const { user, sent } = await open([TREES], { add: () => json({ detail: "Read the link again." }, status) })
    await pick(user)
    await user.click(button("Add source"))
    const alert = within(await screen.findByRole("alert"))
    expect(alert.getByText(new RegExp(says))).toBeInTheDocument()
    if (status === 409) expect(alert.getByRole("link", { name: "Open the promise" })).toHaveAttribute("href", "/promises/5")
    if (status === 422) {
      await user.click(alert.getByRole("button", { name: "Read it again" }))
      await waitFor(() => expect(sent.filter((s) => s.path.endsWith("/read"))).toHaveLength(2))
      for (const passage of await screen.findAllByRole("radio", { name: /\.$/ })) expect(passage).not.toBeChecked()
    }
  })
})
