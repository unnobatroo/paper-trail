import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { candidate, match, row } from "@/test/fixtures"
import { META, json, renderSite, stubApi, tracked } from "@/test/site"

const renderPage = (path = "/review?stage=all") => renderSite(path)
/** The button of a stage, with how much is in it. */
const stage = (name: string) => within(screen.getByRole("radiogroup", { name: "Review stages" })).getByRole("radio", { name })

describe("WorkspacePage", () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem("paper-trail:intro-seen", "1")
  })

  it("shows the stage counts and the commitments the API returns", async () => {
    stubApi()
    renderPage()
    expect(await screen.findByRole("button", { name: /^Fák ültetése/ })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /^Napelemek/ })).toBeInTheDocument()
    // the stages run along the top, each with its count
    expect(stage("Confirm 1")).toBeInTheDocument()
    expect(stage("Search 1")).toBeInTheDocument()
  })

  it("asks the server for the stage you pick, because filtering lives on the server", async () => {
    const calls = stubApi()
    renderPage()
    await screen.findByRole("button", { name: /^Fák ültetése/ })
    await userEvent.click(stage("Search 1"))
    await waitFor(() => expect(screen.queryByRole("button", { name: /^Fák ültetése/ })).not.toBeInTheDocument())
    expect(calls.some((c) => c.path === "/api/workspace" && c.query.includes("stage=search"))).toBe(true)
  })

  it("opens the first row by itself, so the detail pane is never empty", async () => {
    stubApi()
    renderPage()
    expect(await screen.findByRole("heading", { name: /Fák ültetése/ })).toBeInTheDocument()
  })

  it("confirms with c, posting to the accept endpoint, then moves on to the next row", async () => {
    const calls = stubApi()
    renderPage()
    expect(await screen.findByRole("heading", { name: /Fák ültetése/ })).toBeInTheDocument()
    await userEvent.keyboard("c")
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path === "/api/candidates/1/accept")).toBe(true))
    const next = await screen.findByRole("heading", { name: /Napelemek/ })
    // and takes focus there, since the control that decided is gone
    await waitFor(() => expect(next).toHaveFocus())
  })

  // the pair that was decided stays on the desk under its stamp, and must take no more keys
  it.each([
    ["match", "/review?stage=review", "/api/links/11/decide", [
      row({ stage: "review", group: [candidate({ id: 5, normalized_title: "Fasor" })], pending: [match(11, 0.9, "First source")] }),
      row({ stage: "review", group: [candidate({ id: 6, normalized_title: "Kutak" })], pending: [match(12, 0.8, "Second source")] }),
    ]],
    ["passage", "/review?stage=confirm", "/api/candidates/5/reject", [
      row({ group: [candidate({ id: 5, normalized_title: "Fasor" })] }),
      row({ group: [candidate({ id: 6, normalized_title: "Kutak" })] }),
    ]],
  ])("decides nothing with a key pressed while the %s before is being stamped", async (_, path, decision, rows) => {
    const calls = stubApi(META, [], rows)
    renderPage(path)
    await screen.findByRole("heading", { name: "Fasor" })
    await userEvent.keyboard("r")
    const posts = () => calls.filter((c) => c.method === "POST").map((c) => c.path)
    await waitFor(() => expect(posts()).toEqual([decision]))
    await userEvent.keyboard("1cr")
    // the next one takes the focus and the keys once it is there
    const next = await screen.findByRole("heading", { name: "Kutak" })
    await waitFor(() => expect(next).toHaveFocus())
    expect(posts()).toEqual([decision])
    expect(screen.queryByRole("heading", { name: "Fasor" })).toBeNull()
    for (const chosen of screen.queryAllByRole("radio", { name: "Direct evidence" })) expect(chosen).not.toBeChecked()
    // a moment later, when it can have been seen, it takes them again
    await new Promise((seen) => setTimeout(seen, 400))
    await userEvent.keyboard("r")
    await waitFor(() => expect(posts()).toHaveLength(2))
  })

  describe("the list of matches to judge", () => {
    const three = () => [
      row({ stage: "review", topic: "green", group: [candidate({ id: 5, normalized_title: "Fasor" })], pending: [match(11, 0.9, "First source"), match(13, 0.5, "Third source")] }),
      row({ stage: "review", group: [candidate({ id: 6, normalized_title: "Kutak" })], pending: [match(12, 0.8, "Second source")] }),
    ]
    const listed = () => within(screen.getByRole("complementary", { name: "Details" }).previousElementSibling as HTMLElement).getAllByRole("button").map((b) => b.textContent)

    it("ticks a promise once its last match is decided, leaves it in its place, and opens it again", async () => {
      const calls = stubApi(META, [], three())
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "Fasor" })
      expect(listed()).toEqual(["Trees and parks1 to check", "Fasor2, 2 matches", "Everything else1 to check", "Kutak"])
      expect(screen.getByRole("combobox", { name: "Which match to judge" })).toHaveTextContent("1 of 2")
      await userEvent.keyboard("r")
      await screen.findByRole("heading", { name: "Third source" })
      expect(listed()[1]).toBe("Fasor")
      expect(screen.getByText("2 promises left")).toBeInTheDocument()
      await waitFor(() => expect(screen.getByRole("heading", { name: "Fasor" })).toHaveFocus())
      await userEvent.keyboard("c")
      await screen.findByRole("heading", { name: "Kutak" })
      expect(listed()).toEqual(["Trees and parks1 of 1 checked", "Fasor, checked", "Everything else1 to check", "Kutak"])
      expect(screen.getByText("1 promise left")).toBeInTheDocument()
      expect(screen.getByRole("progressbar", { name: "Promises checked" })).toHaveAttribute("aria-valuetext", "1 of 2")
      // it can be corrected
      await userEvent.click(screen.getByRole("button", { name: "Fasor, checked" }))
      await screen.findByRole("heading", { name: "First source" })
      await userEvent.keyboard("c")
      await waitFor(() => expect(calls.filter((c) => c.path === "/api/links/11/decide")).toHaveLength(2))
    })

    it("keeps what was checked in the list when nothing is left, so it can be corrected", async () => {
      stubApi(META, [], [three()[1]])
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "Kutak" })
      await userEvent.keyboard("r")
      expect(await screen.findByRole("heading", { name: "That’s all of them." })).toBeInTheDocument()
      await userEvent.click(screen.getByRole("button", { name: "Kutak, checked" }))
      expect(await screen.findByRole("heading", { name: "Second source" })).toBeInTheDocument()
      expect(screen.queryByRole("heading", { name: "That’s all of them." })).toBeNull()
    })

    it.each(["j", "k"])("shows the next one at once with %s while the last is being stamped, and passes none", async (key) => {
      stubApi(META, [], three())
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "First source" })
      await userEvent.keyboard("r")
      await waitFor(() => expect(listed()[1]).toBe("Fasor"))
      await userEvent.keyboard(key)
      expect(screen.getByRole("heading", { name: "Third source" })).toBeInTheDocument()
      expect(screen.getByRole("heading", { name: "Fasor" })).toHaveFocus()
      await userEvent.keyboard("j")
      expect(await screen.findByRole("heading", { name: "Second source" })).toBeInTheDocument()
    })

    it("goes on at once with a click while the last is being stamped", async () => {
      stubApi(META, [], three())
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "First source" })
      await userEvent.keyboard("r")
      await waitFor(() => expect(listed()[1]).toBe("Fasor"))
      await userEvent.click(document.body)
      expect(screen.getByRole("heading", { name: "Third source" })).toBeInTheDocument()
    })

    it("leaves whoever goes to the search during a stamp there", async () => {
      stubApi(META, [], three())
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "First source" })
      await userEvent.keyboard("r")
      await waitFor(() => expect(listed()[1]).toBe("Fasor"))
      const box = screen.getByRole("searchbox", { name: "Search promises" })
      await userEvent.click(box)
      expect(screen.getByRole("heading", { name: "Third source" })).toBeInTheDocument()
      expect(box).toHaveFocus()
    })

    it("leaves whoever goes to the search with a key there when the stamp is gone", async () => {
      stubApi(META, [], three())
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "First source" })
      await userEvent.keyboard("r")
      await waitFor(() => expect(listed()[1]).toBe("Fasor"))
      await userEvent.keyboard("/")
      expect(await screen.findByRole("heading", { name: "Third source" })).toBeInTheDocument()
      expect(screen.getByRole("searchbox", { name: "Search promises" })).toHaveFocus()
    })

    it("leaves the focus in what was opened with a key during a stamp", async () => {
      stubApi(META, [], three())
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "First source" })
      await userEvent.keyboard("r")
      await waitFor(() => expect(listed()[1]).toBe("Fasor"))
      await userEvent.keyboard("?")
      const dialog = await screen.findByRole("dialog")
      await screen.findByRole("heading", { name: "Third source", hidden: true })
      expect(dialog).toContainElement(document.activeElement as HTMLElement)
    })

    it("counts nothing until the matches are there", async () => {
      stubApi(META, [], three())
      const answer = globalThis.fetch as unknown as (request: Request) => Promise<Response>
      let letThrough = () => {}
      vi.stubGlobal("fetch", async (request: Request) => {
        if (request.url.includes("stage=review")) await new Promise<void>((resolve) => (letThrough = resolve))
        return answer(request)
      })
      renderPage("/review?stage=confirm")
      await userEvent.click(await screen.findByRole("radio", { name: /^Judge/ }))
      expect(await screen.findByText("Loading…")).toBeInTheDocument()
      expect(screen.queryByText(/left$/)).toBeNull()
      expect(screen.queryByRole("progressbar", { name: "Promises checked" })).toBeNull()
      letThrough()
      expect(await screen.findByText("2 promises left")).toBeInTheDocument()
    })

    it("is one card without headers where the API knows no topics", async () => {
      stubApi({ ...META, topics: [] }, [], three())
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "Fasor" })
      expect(listed()).toEqual(["Fasor2, 2 matches", "Kutak"])
    })

    it("ticks nothing when the decision fails", async () => {
      const calls = stubApi(META, [], three())
      const answer = globalThis.fetch as unknown as (request: Request) => Promise<Response>
      vi.stubGlobal("fetch", async (request: Request) => {
        const response = await answer(request)
        return request.method === "POST" ? new Response(JSON.stringify({ detail: "down" }), { status: 500 }) : response
      })
      renderPage("/review?stage=review&match=12")
      await screen.findByRole("heading", { name: "Kutak" })
      await userEvent.keyboard("r")
      await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true))
      await waitFor(() => expect(screen.getByRole("button", { name: "Reject" })).toBeEnabled())
      expect(screen.getByText("0 checked")).toBeInTheDocument()
      expect(screen.getByRole("heading", { name: "Kutak" })).toBeInTheDocument()
    })

    it("leaves a reviewer who went on where they are when a slow decision comes through", async () => {
      stubApi(META, [], three())
      const answer = globalThis.fetch as unknown as (request: Request) => Promise<Response>
      let letThrough = () => {}
      vi.stubGlobal("fetch", async (request: Request) => {
        if (request.method === "POST") await new Promise<void>((resolve) => (letThrough = resolve))
        return answer(request)
      })
      renderPage("/review?stage=review&match=12")
      await screen.findByRole("heading", { name: "Kutak" })
      await userEvent.keyboard("r")
      await userEvent.keyboard("kk")
      await screen.findByRole("heading", { name: "First source" })
      letThrough()
      await screen.findByText("1 checked")
      expect(screen.getByRole("heading", { name: "First source" })).toBeInTheDocument()
    })
  })

  describe("a decision whose answer comes late", () => {
    /** Holds back what is posted until the function is called. */
    const hold = () => {
      const answer = globalThis.fetch as unknown as (request: Request) => Promise<Response>
      let letThrough = () => {}
      vi.stubGlobal("fetch", async (request: Request) => {
        if (request.method === "POST") await new Promise<void>((resolve) => (letThrough = resolve))
        return answer(request)
      })
      return () => letThrough()
    }
    const fetched = (calls: ReturnType<typeof stubApi>) => calls.filter((c) => c.path === "/api/workspace").length

    it("doesn't pull the reviewer back who left for another page", async () => {
      const calls = stubApi(META, [], [
        row({ stage: "review", group: [candidate({ id: 5, normalized_title: "Fasor" })], pending: [match(11, 0.9, "First source")] }),
        row({ stage: "review", group: [candidate({ id: 6, normalized_title: "Kutak" })], pending: [match(12, 0.8, "Second source")] }),
      ])
      const letThrough = hold()
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "Fasor" })
      await userEvent.keyboard("r")
      await userEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "All promises" }))
      await screen.findByRole("heading", { name: "Every promise" })
      const before = fetched(calls)
      letThrough()
      await waitFor(() => expect(fetched(calls)).toBeGreaterThan(before))
      expect(screen.getByRole("heading", { name: "Every promise" })).toBeInTheDocument()
    })

    it("moves nothing when an entry with the number of the match is open by then", async () => {
      const calls = stubApi(META, [], [
        row({ stage: "review", group: [candidate({ id: 5, normalized_title: "Fasor" })], pending: [match(11, 0.9, "First source"), match(12, 0.8, "Second source")] }),
        row({ group: [candidate({ id: 11, normalized_title: "Kutak" })] }),
      ])
      const letThrough = hold()
      renderPage("/review?stage=review")
      await screen.findByRole("heading", { name: "First source" })
      await userEvent.keyboard("r")
      await userEvent.click(stage("Confirm 1"))
      await screen.findByRole("heading", { name: "Kutak" })
      const before = fetched(calls)
      letThrough()
      await waitFor(() => expect(fetched(calls)).toBeGreaterThan(before))
      expect(stage("Confirm 1")).toBeChecked()
      expect(screen.getByRole("heading", { name: "Kutak" })).toBeInTheDocument()
    })
  })

  it("selects every shown row at once, and lets them go again", async () => {
    stubApi()
    renderPage()
    const all = await screen.findByRole("checkbox", { name: "Select all shown" })
    await userEvent.click(all)
    expect(screen.getByText("2 selected")).toBeInTheDocument()
    await userEvent.click(all)
    expect(screen.queryByText("2 selected")).not.toBeInTheDocument()
  })

  it("asks before a bulk decision, and decides nothing when it is cancelled", async () => {
    const calls = stubApi()
    renderPage()
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select Fák ültetése" }))
    const bulk = within(screen.getByRole("region", { name: "Bulk actions" }))
    await userEvent.click(bulk.getByRole("button", { name: "Reject" }))
    let ask = await screen.findByRole("dialog", { name: "Reject 1 source mention?" })
    await userEvent.click(within(ask).getByRole("button", { name: "Cancel" }))
    expect(calls.some((c) => c.path === "/api/candidates/bulk")).toBe(false)
    await userEvent.click(bulk.getByRole("button", { name: "Confirm 1", hidden: true }))
    ask = await screen.findByRole("dialog", { name: "Confirm 1 source mention?" })
    await userEvent.click(within(ask).getByRole("button", { name: "Confirm 1" }))
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.path === "/api/candidates/bulk")).toBe(true))
  })

  it("leaves quotes that weren't found on their page out of a bulk confirm, and says so", async () => {
    const calls = stubApi(META, [row({ group: [candidate({ id: 3, normalized_title: "Kerékpárutak", excerpt_on_page: false })] })])
    renderPage()
    await userEvent.click(await screen.findByRole("checkbox", { name: "Select Kerékpárutak" }))
    const bulk = within(screen.getByRole("region", { name: "Bulk actions" }))
    // on its own there is nothing to confirm
    await userEvent.click(bulk.getByRole("button", { name: "Confirm 1" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    await userEvent.click(bulk.getByRole("button", { name: "Reject" }))
    let ask = await screen.findByRole("dialog", { name: "Reject 1 source mention?" })
    expect(ask).toHaveTextContent("1 of them has a quote that wasn't found on its page")
    await userEvent.click(within(ask).getByRole("button", { name: "Cancel" }))
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Fák ültetése", hidden: true }))
    await userEvent.click(bulk.getByRole("button", { name: "Confirm 2", hidden: true }))
    ask = await screen.findByRole("dialog", { name: "Confirm 1 source mention?" })
    expect(ask).toHaveTextContent("1 more is left out")
    await userEvent.click(within(ask).getByRole("button", { name: "Confirm 1" }))
    await waitFor(() => expect(calls.find((c) => c.path === "/api/candidates/bulk")?.body).toEqual({ accept: [1], reject: [], reject_rest: false }))
  })

  it("leaves a reviewer at the mention they picked while the decision on another was on its way", async () => {
    const mentions = [candidate({ id: 5, normalized_title: "Fasor", source_page: 6 }), candidate({ id: 6, normalized_title: "Fasor", source_page: 9 })]
    stubApi(META, [], [row({ group: mentions }), row({ group: [candidate({ id: 7, normalized_title: "Kutak" })] })])
    const answer = globalThis.fetch as unknown as (request: Request) => Promise<Response>
    let letThrough = () => {}
    vi.stubGlobal("fetch", async (request: Request) => {
      if (request.method === "POST") await new Promise<void>((resolve) => (letThrough = resolve))
      return answer(request)
    })
    renderPage("/review?stage=confirm")
    await screen.findByRole("heading", { name: "Fasor" })
    await userEvent.keyboard("r")
    await userEvent.click(screen.getByRole("combobox", { name: "Which mention to show" }))
    await userEvent.click(await screen.findByRole("option", { name: /Mention 2 of 2/ }))
    await userEvent.click(screen.getByRole("button", { name: "Edit" }))
    letThrough()
    await screen.findByText("Rejected.")
    expect(screen.getByRole("button", { name: "Edit" })).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByRole("heading", { name: "Fasor" })).toBeInTheDocument()
  })

  it("keeps c and r from deciding past an open edit form", async () => {
    const calls = stubApi()
    renderPage()
    const edit = await screen.findByRole("button", { name: "Edit" })
    await userEvent.click(edit)
    await userEvent.keyboard("cr")
    expect(calls.filter((c) => c.method === "POST")).toEqual([])
    await userEvent.click(edit)
    await userEvent.keyboard("c")
    await waitFor(() => expect(calls.some((c) => c.path === "/api/candidates/1/accept")).toBe(true))
  })

  it("doesn't confirm a quote that wasn't found on its page", async () => {
    const calls = stubApi(META, [row({ group: [candidate({ id: 3, normalized_title: "Kerékpárutak", excerpt_on_page: false })] })])
    renderPage("/review?stage=all&row=3")
    expect(await screen.findByText(/so it can’t be confirmed/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled()
    await userEvent.keyboard("c")
    expect(calls.filter((c) => c.method === "POST")).toEqual([])
  })

  it("names the page and says how many rows are listed", async () => {
    stubApi()
    renderPage("/review?stage=search")
    await screen.findByRole("button", { name: /^Napelemek/ })
    expect(document.title).toBe("To search · Review · test · Paper Trail")
    expect(screen.getByText("1 promise listed")).toHaveAttribute("role", "status")
  })

  it("opens a row over the list where the window is too short for both", async () => {
    const real = window.matchMedia
    vi.stubGlobal("matchMedia", (query: string) => ({ ...real(query), matches: query.includes("height") }))
    stubApi()
    renderPage()
    const open = await screen.findByRole("button", { name: /^Fák ültetése/ })
    expect(screen.queryByRole("complementary", { name: "Details" })).not.toBeInTheDocument()
    await userEvent.click(open)
    expect(within(await screen.findByRole("dialog")).getByRole("button", { name: /^Confirm/ })).toBeInTheDocument()
  })

  it("moves down with j", async () => {
    stubApi()
    renderPage()
    await screen.findByRole("heading", { name: /Fák ültetése/ })
    await userEvent.keyboard("j")
    expect(await screen.findByRole("heading", { name: /Napelemek/ })).toBeInTheDocument()
  })

  it("shows the next row from its top, however far down the last one was read", async () => {
    stubApi()
    renderPage()
    await screen.findByRole("heading", { name: /Fák ültetése/ })
    // the pair that is leaving is out of reach, and may stay as it was
    const scrolled = () => [...document.querySelectorAll("aside [data-slot=desk-pair], aside [data-slot=desk-pair] *")].filter((el) => !el.closest("[inert]"))
    for (const el of scrolled()) el.scrollTop = 300
    await userEvent.keyboard("j")
    await screen.findByRole("heading", { name: /Napelemek/ })
    expect(scrolled().length).toBeGreaterThan(0)
    expect(scrolled().filter((el) => el.scrollTop > 0)).toEqual([])
  })

  it("asks the server for every kind, whatever the list shows", async () => {
    const calls = stubApi()
    renderPage()
    await screen.findByRole("button", { name: /^Fák ültetése/ })
    // the kind filter lives in the client, so the server is always asked for all kinds
    expect(calls.filter((c) => c.path === "/api/workspace").every((c) => c.query.includes("type=all"))).toBe(true)
  })

  it("lists the keyboard shortcuts on ?", async () => {
    stubApi()
    renderPage()
    await screen.findByRole("button", { name: /^Fák ültetése/ })
    await userEvent.keyboard("?")
    expect(await screen.findByRole("dialog", { name: "Keyboard shortcuts" })).toBeInTheDocument()
  })

  it("keeps headings out of sight, and shows them when asked", async () => {
    const calls = stubApi()
    renderPage()
    await userEvent.click(await screen.findByRole("button", { name: "Show 2 headings" }))
    await waitFor(() => expect(calls.some((c) => c.path === "/api/workspace" && c.query.includes("headings=true"))).toBe(true))
    expect(await screen.findByRole("button", { name: "Hide headings" })).toBeInTheDocument()
  })

  it("ignores shortcuts while typing in the search box", async () => {
    const calls = stubApi()
    renderPage()
    await screen.findByRole("button", { name: /^Fák ültetése/ })
    const box = screen.getByRole("searchbox", { name: "Search promises" })
    box.focus()
    await userEvent.keyboard("jc")
    expect(box).toHaveValue("jc")
    expect(calls.filter((c) => c.method === "POST")).toEqual([])
  })

  it("saves a review key only when the server takes it, and says what is wrong with another", async () => {
    stubApi({ ...META, review_required: true })
    const api = globalThis.fetch
    vi.stubGlobal("fetch", async (input: Request) => {
      if (!input.url.endsWith("/api/review-key/check")) return api(input)
      return input.headers.get("x-review-key") === "the right one" ? new Response(null, { status: 204 }) : json({ detail: "wrong" }, 403)
    })
    renderPage()
    await userEvent.click(await screen.findByRole("button", { name: "Settings" }))
    let field = await screen.findByLabelText("Review key")
    const tryKey = async (key: string) => {
      await userEvent.clear(field)
      await userEvent.type(field, `${key}{Enter}`)
    }
    await tryKey("wrong")
    expect(await screen.findByRole("alert")).toHaveTextContent("That’s not the right key.")
    // what Vercel shows in place of a secret
    await tryKey("••••••••••")
    expect(await screen.findByRole("alert")).toHaveTextContent("That isn’t the key itself.")
    expect(localStorage.getItem("paper-trail.review-key")).toBeNull()
    // what was refused is gone with the dialog
    await userEvent.keyboard("{Escape}")
    await userEvent.click(await screen.findByRole("button", { name: "Settings" }))
    field = await screen.findByLabelText("Review key")
    expect(field).toHaveValue("")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    await tryKey("the right one")
    await waitFor(() => expect(localStorage.getItem("paper-trail.review-key")).toBe("the right one"))
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })

  it("is read-only until the review key is saved, when the deployment asks for one", async () => {
    const calls = stubApi({ ...META, review_required: true })
    renderPage()
    // it is there from the start, unseen, to keep its room
    const note = await screen.findByText(/^Read-only without a review key/)
    await waitFor(() => expect(note).not.toHaveAttribute("inert"))
    // the first row opens by itself, with its decision buttons switched off
    expect(await screen.findByRole("button", { name: "Confirm" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Reject" })).toBeDisabled()
    await userEvent.keyboard("c")
    expect(calls.filter((c) => c.method === "POST")).toEqual([])
  })

  it("says what the public site can't save, and doesn't offer it", async () => {
    const calls = stubApi({ ...META, sources_only: true }, [tracked(5, "Fasor telepítése", {})])
    renderPage("/review?stage=confirm")
    expect(await screen.findByText("Only sources can be changed here")).toBeInTheDocument()
    expect(await screen.findByRole("button", { name: "Confirm" })).toBeDisabled()
    expect(screen.queryByRole("button", { name: "Ingest" })).toBeNull()
    await userEvent.click(stage("Search 1"))
    expect(await screen.findByRole("button", { name: /^Find .*all 1$/ })).toBeDisabled()
    await userEvent.click(stage("Checked 1"))
    expect(await screen.findByRole("button", { name: /^Correct: / })).toBeEnabled()
    expect(screen.queryByText("Only sources can be changed here")).toBeNull()
    // no jobs run there, so none are asked about
    expect(calls.filter((c) => c.path === "/api/jobs" || c.method === "POST")).toEqual([])
  })

  it("corrects a confirmed source, with a reason that is said to be public", async () => {
    const calls = stubApi(undefined, [tracked(5, "Fasor telepítése", {})])
    renderPage("/review?stage=done&row=5")
    await userEvent.click(await screen.findByRole("button", { name: /^Correct: / }))
    const dialog = within(await screen.findByRole("dialog", { name: "Correct this source" }))
    expect(dialog.getByRole("button", { name: "Save correction" })).toBeDisabled()
    await userEvent.click(dialog.getByRole("radio", { name: "Supporting" }))
    const reason = dialog.getByRole("textbox", { name: /^Why/ })
    expect(reason).toHaveAccessibleDescription(/This will be public/)
    await userEvent.type(reason, "It only announces the work.")
    await userEvent.click(dialog.getByRole("button", { name: "Save correction" }))
    await waitFor(() => expect(calls.find((c) => c.method === "POST")).toMatchObject({
      path: "/api/links/2005/decide", body: { decision: "accept", relationship: "supporting", reason: "It only announces the work." },
    }))
  })

  it("marks a whole promise as done after saying that it is public, and takes it back with a reason", async () => {
    const open = tracked(5, "Fasor telepítése", {})
    const calls = stubApi(undefined, [open])
    const posted = () => calls.filter((c) => c.method === "POST")
    renderPage("/review?stage=done&row=5")
    await userEvent.click(await screen.findByRole("button", { name: "Mark as done" }))
    const asks = within(await screen.findByRole("dialog", { name: "Is the whole promise done?" }))
    expect(asks.getByText("Fasor telepítése")).toBeInTheDocument()
    expect(asks.getByText("This will be public.")).toBeInTheDocument()
    const reads = calls.length
    // the stub answers a write with what the next read then shows
    Object.assign(open, { verdict: "done", done_at: "2026-12-22T10:00:00Z" })
    await userEvent.click(asks.getByRole("button", { name: "Mark as done" }))
    await waitFor(() => expect(posted()).toMatchObject([{ path: "/api/promises/5/done", body: { done: true, reason: null } }]))
    const takeBack = await screen.findByRole("button", { name: "Take it back" })
    expect(calls.slice(reads).some((c) => c.path === "/api/workspace")).toBe(true)
    expect(screen.getByText("22 December 2026")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Mark as done" })).toBeNull()

    await userEvent.click(takeBack)
    const back = within(await screen.findByRole("dialog", { name: "Take back that it’s done?" }))
    await userEvent.type(back.getByRole("textbox", { name: /^Why/ }), "Only one street.")
    await userEvent.click(back.getByRole("button", { name: "Take it back" }))
    await waitFor(() => expect(posted()[1]).toMatchObject({ path: "/api/promises/5/done", body: { done: false, reason: "Only one street." } }))
  })

  it.each([
    ["without direct evidence", META, "supporting"],
    ["for someone who can only read", { ...META, review_required: true }, "direct_implementation"],
  ])("has no way to mark a promise as done %s", async (_, meta, relationship) => {
    const it = tracked(5, "Fasor telepítése", {})
    it.trail[0].relationships = [relationship as never]
    stubApi(meta, [it])
    renderPage("/review?stage=done&row=5")
    expect(await screen.findByText("1 confirmed source")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Mark as done" })).toBeNull()
  })

  it("says so when a stage has nothing in it, and keeps the way to the others", async () => {
    stubApi()
    renderPage("/review?stage=done")
    expect(await screen.findByRole("heading", { name: "Nothing decided yet." })).toBeInTheDocument()
    expect(stage("Confirm 1")).toBeInTheDocument()
  })
})

describe("WorkspacePage, an older link to a row", () => {
  beforeEach(() => localStorage.setItem("paper-trail:intro-seen", "1"))

  it("keeps the stage you pick, even with a row open", async () => {
    stubApi()
    renderPage("/review?stage=search&row=2")
    await screen.findByRole("button", { name: /^Napelemek/ })
    await userEvent.click(stage("Confirm 1"))
    await waitFor(() => expect(stage("Confirm 1")).toHaveAttribute("aria-checked", "true"))
  })

  it("opens the row whatever its stage, looking in every stage", async () => {
    const calls = stubApi()
    renderPage("/?row=2")
    // row 2 waits in Search, not in the default Confirm
    expect(await screen.findByRole("button", { name: /^Napelemek/ })).toBeInTheDocument()
    expect(calls.some((c) => c.path === "/api/workspace" && c.query.includes("stage=all"))).toBe(true)
  })
})

describe("WorkspacePage, the review without a stage in its address", () => {
  beforeEach(() => localStorage.setItem("paper-trail:intro-seen", "1"))

  it("opens on the first stage with something waiting, and lets you pick an empty one", async () => {
    stubApi(META, [], [row({ kind: "measure", stage: "search", group: [candidate({ id: 2, normalized_title: "Napelemek", review_status: "accepted" })] })])
    renderPage("/review")
    expect(await screen.findByRole("button", { name: /^Napelemek/ })).toBeInTheDocument()
    expect(stage("Search 1")).toHaveAttribute("aria-checked", "true")
    await userEvent.click(stage("Confirm 0"))
    expect(await screen.findByText("Nothing to confirm.")).toBeInTheDocument()
    expect(stage("Confirm 0")).toHaveAttribute("aria-checked", "true")
  })
})

describe("WorkspacePage, the first time", () => {
  beforeEach(() => localStorage.clear())

  it("introduces itself once, and can show the reader around", async () => {
    stubApi()
    renderPage()
    const intro = await screen.findByRole("dialog")
    await userEvent.click(within(intro).getByRole("button", { name: "Show me around" }))
    // the step is a dialog named by its own heading, so it reads on its own. (hidden: jsdom never
    // finishes the intro's closing animation, so the page behind it stays marked hidden here)
    const heading = await screen.findByRole("heading", { name: "One record for everyone", hidden: true })
    expect(heading.closest("[role=dialog]")).toHaveAttribute("aria-labelledby", heading.id)
    expect(localStorage.getItem("paper-trail:intro-seen")).toBe("1")
  })
})
