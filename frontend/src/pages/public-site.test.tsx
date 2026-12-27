import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { WorkspaceRow } from "@/api/client"
import { META, renderSite, stubApi, tracked } from "@/test/site"

const fasor = tracked(5, "Fasor telepítése", { topic: "green", deadline_year: 2025 })
const road = tracked(6, "Kerékpárút építése", { deadline_year: 2027, verdict: "gap", trail: [], evidence: 0 })
const heading = (name: string) => screen.findByRole("heading", { name, level: 1 })
const box = () => screen.getByLabelText("Look up a promise")
const link = (name: string | RegExp) => screen.findByRole("link", { name })

beforeEach(() => {
  vi.stubGlobal("scrollTo", () => {})
  stubApi(undefined, [fasor, road])
})

describe("the front page", () => {
  it("asks the question, and leads to everything without an introduction in the way", async () => {
    renderSite("/")
    expect(await heading("Did the council keep its promises?")).toBeInTheDocument()
    expect(await link("or read all 2")).toHaveAttribute("href", "/promises")
    expect(await link("Trees and parks")).toHaveAttribute("href", "/promises?topic=green")
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("takes what is typed to the list, and the focus with it", async () => {
    renderSite("/")
    await userEvent.type(await screen.findByLabelText("Look up a promise"), "fasor{Enter}")
    expect(await link(/Fasor telepítése/)).toHaveAttribute("href", "/promises/5?q=fasor")
    // the front page fades out beside it
    const list = within(document.querySelector<HTMLElement>("main[data-view=list]")!)
    await waitFor(() => expect(list.getByLabelText("Look up a promise")).toHaveFocus())
    expect(document.title).toBe("All promises · Paper Trail")
  })

  it("takes several results along to the list", async () => {
    stubApi(undefined, [{ ...fasor, verdict: "review" }, road])
    renderSite("/")
    await userEvent.click(await screen.findByRole("combobox", { name: "Filter by result: All results" }))
    await userEvent.click(await screen.findByRole("option", { name: /^Being checked/ }))
    await userEvent.click(await screen.findByRole("option", { name: /^No evidence found yet/ }))
    await userEvent.keyboard("{Escape}")
    await userEvent.click(screen.getByRole("button", { name: "Look it up" }))
    expect(await link(/Fasor telepítése/)).toHaveAttribute("href", expect.stringMatching(/record=review&record=gap|record=gap&record=review/))
  })
})

describe("a page on the front page's desk", () => {
  it("says in its name that a contract behind it was cancelled", async () => {
    const marks = [{ candidate_id: 5, page: 6, boxes: [0.3, 0.32].map((y) => ({ x: 0.1, y, w: 0.8, h: 0.02 })) }]
    stubApi(undefined, [{ ...fasor, contract_changed: true }, road], undefined, { url: "/map.webp", pages: 10, columns: 5, page_width: 100, page_height: 141, marks })
    renderSite("/")
    expect(await link("Fasor telepítése, page 6. A contract behind this was later amended or cancelled.")).toHaveAttribute("href", "/promises/5")
  })
})

describe("the wall", () => {
  beforeEach(() => {
    // a wall needs a width to hang things on
    vi.stubGlobal("ResizeObserver", class {
      heard: ResizeObserverCallback
      constructor(heard: ResizeObserverCallback) {
        this.heard = heard
      }
      observe() {
        setTimeout(() => this.heard([{ borderBoxSize: [{ inlineSize: 1300, blockSize: 600 }], contentRect: { width: 1300, height: 600 } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver))
      }
      unobserve() {}
      disconnect() {}
    })
  })

  it("is one stop for Tab, and the arrow keys walk it", async () => {
    renderSite("/")
    const wall = await screen.findByRole("group", { name: /^Every promise/ })
    const links = await within(wall).findAllByRole("link")
    expect(links).toHaveLength(2)
    expect(links.filter((l) => l.tabIndex === 0)).toHaveLength(1)
    const first = links.find((l) => l.tabIndex === 0)!
    act(() => first.focus())
    for (const key of ["{ArrowRight}", "{ArrowDown}", "{ArrowLeft}"]) {
      await userEvent.keyboard(key)
      if (document.activeElement !== first) break
    }
    expect(document.activeElement).not.toBe(first)
    expect(links).toContain(document.activeElement)
    expect(document.activeElement).toHaveAttribute("tabindex", "0")
  })

  it("leads from a group to its promises in the list where one can only tap", async () => {
    const { matchMedia } = window
    vi.stubGlobal("matchMedia", (query: string) => ({ ...matchMedia(query), matches: query === "(hover: none)" }))
    renderSite("/")
    await userEvent.click(await screen.findByRole("radio", { name: "Topics" }))
    await userEvent.click(await screen.findByRole("link", { name: "Trees and parks, 1 promise" }))
    expect(await screen.findByRole("button", { name: "Trees and parks" })).toHaveAttribute("aria-pressed", "true")
    expect(screen.queryByRole("link", { name: /Kerékpárút/ })).toBeNull()
  })
})

describe("the footer", () => {
  it.each(["/", "/promises", "/promises/5", "/what-changed", "/how-it-works", "/promises/999", "/nowhere"])("is at the bottom of %s", async (path) => {
    renderSite(path)
    expect(await screen.findByRole("contentinfo")).toHaveTextContent("Source code")
  })
})

describe("the header", () => {
  it("leads to what changed, whose heading keeps the focus while the changes come", async () => {
    renderSite("/promises")
    await link(/Fasor/)
    await userEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "What changed" }))
    await screen.findByText("Nothing has changed yet.")
    expect(await heading("What changed")).toHaveFocus()
  })

  it("opens a list of the other pages, and the page chosen takes the focus", async () => {
    renderSite("/promises")
    await link(/Fasor/)
    const button = screen.getByRole("button", { name: "Menu", expanded: false })
    await userEvent.click(button)
    expect(button).toHaveAttribute("aria-expanded", "true")
    const more = () => screen.queryByRole("navigation", { name: "More pages" })
    await waitFor(() => expect(more()).not.toBeNull())
    await userEvent.keyboard("{Escape}")
    await waitFor(() => expect(more()).toBeNull())
    expect(button).toHaveFocus()
    await userEvent.click(button)
    await userEvent.click(within(await screen.findByRole("navigation", { name: "More pages" })).getByRole("link", { name: "How it works" }))
    expect(await heading("How it works")).toHaveFocus()
    await waitFor(() => expect(more()).toBeNull())
    expect(await heading("How it works")).toHaveFocus()
  })
})

describe("while the server still reads the pages", () => {
  // the map hasn't answered: it takes seconds when the PDF has to be fetched first
  const waiting = () => stubApi(undefined, [fasor, road], undefined, new Promise(() => {}))

  it("shows the promises already", async () => {
    waiting()
    renderSite("/promises/5")
    expect(await heading("Fasor telepítése")).toBeInTheDocument()
    expect(screen.getByRole("status", { name: "Loading the page" })).toBeInTheDocument()
  })

  it("keeps the wall's place, and can already arrange it another way", async () => {
    waiting()
    renderSite("/")
    expect(await screen.findByRole("heading", { name: /whole plan/ })).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "Pages" })).toBeChecked()
    await userEvent.click(screen.getByRole("radio", { name: "Topics" }))
    expect(screen.getByRole("radio", { name: "Topics" })).toBeChecked()
  })
})

describe("the list", () => {
  it("opens an address with filters and a search on just those promises, and lets them all back", async () => {
    renderSite("/promises?by=2027&q=kerekpar")
    expect(await link(/Kerékpárút építése/)).toHaveAttribute("href", "/promises/6?by=2027&q=kerekpar")
    expect(screen.queryByRole("link", { name: /Fasor/ })).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Show all" }))
    expect(await link(/Fasor/)).toBeInTheDocument()
    expect(box()).toHaveValue("")
  })

  it("narrows to a topic, and lets it go again", async () => {
    renderSite("/promises")
    const topic = await screen.findByRole("button", { name: "Trees and parks" })
    await userEvent.click(topic)
    expect(topic).toHaveAttribute("aria-pressed", "true")
    expect(screen.getByText("1 promise")).toHaveAttribute("role", "status")
    await userEvent.click(topic)
    expect(screen.getByText("All 2 promises")).toBeInTheDocument()
  })

  it("takes several topics", async () => {
    stubApi({ ...META, topics: [...META.topics, { code: "water", label: "Water" }] }, [fasor, { ...road, topic: "water" }])
    renderSite("/promises?topic=green")
    expect(await screen.findByText("1 promise")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Water" }))
    expect(screen.getByText("All 2 promises")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Trees and parks" })).toHaveAttribute("aria-pressed", "true")
  })

  it("narrows to a result, counting what the topic leaves of each", async () => {
    stubApi(undefined, [{ ...fasor, verdict: "review" }, { ...road, verdict: "gap" }])
    renderSite("/promises?record=review")
    const filter = () => screen.getByRole("combobox")
    expect(await screen.findByRole("combobox", { name: "Filter by result: Being checked" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: /Kerékpárút/ })).toBeNull()
    await userEvent.click(filter())
    expect(await screen.findByRole("option", { name: /^No evidence found yet ?1$/ })).toBeInTheDocument()
    await userEvent.click(screen.getByRole("option", { name: /^All results ?2$/ }))
    expect(screen.getByText("All 2 promises")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Trees and parks" }))
    await userEvent.click(filter())
    expect(await screen.findByRole("option", { name: /^Being checked ?1$/ })).toBeInTheDocument()
    expect(screen.queryByRole("option", { name: /^No evidence found yet/ })).toBeNull()
  })

  it("names a result nobody has, and lets it go", async () => {
    renderSite("/promises?record=done")
    await userEvent.click(await screen.findByRole("combobox", { name: "Filter by result: Evidence it’s done" }))
    await userEvent.click(await screen.findByRole("option", { name: /^All results/ }))
    expect(screen.getByText("All 2 promises")).toBeInTheDocument()
  })

  it("searches from beside an open promise, and keeps the search for the list", async () => {
    renderSite("/promises/5")
    await userEvent.type(await screen.findByRole("searchbox", { name: "Search promises" }), "fas")
    const nav = within(screen.getByRole("navigation", { name: "Promises in this list" }))
    await waitFor(() => expect(nav.getByText("1 promise", { selector: "[role=status]" })).toBeInTheDocument())
    // at once, before the address has it
    expect(nav.getByRole("link", { name: "All promises" })).toHaveAttribute("href", "/promises?q=fas")
  })

  it("shows what is found beside an open promise from its start", async () => {
    renderSite("/promises/5")
    const search = await screen.findByRole("searchbox", { name: "Search promises" })
    const pane = () => screen.getByRole("navigation", { name: "Promises in this list" }).querySelector(".overflow-y-auto")!
    // the open promise comes into view in the new list
    const scroll = vi.fn(() => { pane().scrollTop = 300 })
    Element.prototype.scrollIntoView = scroll
    await userEvent.click(search)
    await userEvent.paste("fas")
    await waitFor(() => expect(scroll).toHaveBeenCalled())
    expect(pane().scrollTop).toBe(0)
    Reflect.deleteProperty(Element.prototype, "scrollIntoView")
  })

  it("keeps the review's search to the review, and brings it back with Back", async () => {
    localStorage.setItem("paper-trail:intro-seen", "1")
    const back = renderSite("/review?stage=all&q=fa")
    expect(await screen.findByRole("searchbox")).toHaveValue("fa")
    await userEvent.click(screen.getByRole("button", { name: "Menu" }))
    await userEvent.click(within(await screen.findByRole("navigation", { name: "More pages" })).getByRole("link", { name: "All promises" }))
    expect(await link(/Fasor/)).toBeInTheDocument()
    expect(box()).toHaveValue("")
    act(() => back())
    await waitFor(() => expect(screen.getByRole("searchbox")).toHaveValue("fa"))
  })
})

describe("a promise's page", () => {
  it("shows its words and its confirmed source", async () => {
    renderSite("/promises/5")
    expect(await heading("Fasor telepítése")).toBeInTheDocument()
    expect(screen.getByText("Fasor telepítése 2025-ig")).toBeInTheDocument()
    expect(screen.getByText("Evidence found")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /^Hír: Fasor telepítése/ })).toHaveAttribute("href", "https://example.org/news")
    expect(document.title).toBe("Fasor telepítése · Paper Trail")
  })

  it.each(["done", "progress", "reported", "review", "gap", "unsearched"] as const)("says a person checked it only where one did: %s", async (verdict) => {
    stubApi(undefined, [{ ...fasor, verdict }])
    renderSite("/promises/5")
    await heading("Fasor telepítése")
    expect(!!screen.queryByText("Checked by")).toBe(["done", "progress", "reported"].includes(verdict))
  })

  it("shows no proof its result doesn't claim", async () => {
    stubApi(undefined, [{ ...fasor, verdict: "gap" } as WorkspaceRow])
    renderSite("/promises/5")
    expect(await screen.findByText("No evidence found yet")).toBeInTheDocument()
    expect(screen.queryByText("Evidence found")).toBeNull()
    expect(screen.getByRole("button", { name: /1 other page we read/ })).toBeInTheDocument()
  })

  it("shows what only the council reports as its own word, not as proof", async () => {
    const own = structuredClone(fasor)
    own.verdict = "reported"
    own.trail[0].evidence[0].progress_report = true
    stubApi(undefined, [own])
    renderSite("/promises/5")
    expect(await screen.findByText("Council reports progress")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /^Hír: Fasor telepítése/ }).closest("article")).toHaveTextContent("Council’s own progress report")
    expect(screen.queryByText(/other page/)).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Council’s own progress report" }))
    expect(await screen.findByText("The council about its own work.")).toBeInTheDocument()
  })

  it("says when a contract behind it was cancelled, in the list, on its page and in its history", async () => {
    const said = "A contract behind this was later amended or cancelled."
    const marked = { id: 1, happened_at: "2026-12-22T10:00:00", kind: "marked_done", promise_id: 5, promise_title: "Fasor", source_title: null, source_url: null, reason: null, contract_changed: true }
    stubApi(undefined, [{ ...fasor, verdict: "done", contract_changed: true }, road], undefined, undefined, [marked])
    renderSite("/promises")
    expect(screen.queryByRole("link", { name: /Kerékpárút.*cancelled/ })).toBeNull()
    // for a pointer the tag says it in short; a screen reader hears it once, in full
    const row = await link(/Fasor telepítése.*Evidence it’s done.*later amended or cancelled/)
    expect(within(row).getByText("contract changed")).toHaveAttribute("aria-hidden", "true")
    await userEvent.click(row)
    await heading("Fasor telepítése")
    const page = within(document.querySelector<HTMLElement>("main[data-view=promise]") ?? document.body)
    expect(page.getByText("Evidence it’s done").parentElement?.parentElement).toHaveTextContent(said)
    expect(within(await screen.findByRole("region", { name: "History" })).getByText(said)).toBeInTheDocument()
  })

  it("links to a saved copy only when the archive kept the quote", async () => {
    const copy = (has_quote: boolean) => ({ url: "https://web.archive.org/x", captured_at: "2026-12-20T09:00:00Z", has_quote })
    const kept = (has_quote: boolean) => ({ ...fasor, trail: [{ ...fasor.trail[0], saved_copies: [copy(has_quote)] }] }) as WorkspaceRow
    stubApi(undefined, [kept(true), { ...kept(false), id: 7, group: [{ ...fasor.group[0], id: 7 }] }])
    renderSite("/promises/5")
    expect(await link(/^Saved copy, 20 December 2026/)).toHaveAttribute("href", "https://web.archive.org/x")
    await userEvent.keyboard("{ArrowRight}")
    await waitFor(() => expect(screen.queryByRole("link", { name: /^Saved copy/ })).toBeNull())
  })

  it("goes to its neighbours with the arrow keys, its heading taking the focus", async () => {
    renderSite("/promises/5")
    await heading("Fasor telepítése")
    await userEvent.keyboard("{ArrowRight}")
    const next = await heading("Kerékpárút építése")
    await waitFor(() => expect(next).toHaveFocus())
    expect(screen.getByRole("link", { name: "Next promise" })).toHaveAttribute("aria-disabled", "true")
  })

  it("lists the others by topic with their results, in the order the arrows follow", async () => {
    // by result the road comes first, by topic the trees do
    stubApi(undefined, [{ ...road, verdict: "done" }, { ...fasor, verdict: "review" }, tracked(7, "Faültetés", { topic: "green", verdict: "reported" })])
    renderSite("/promises/5")
    await heading("Fasor telepítése")
    const list = within(screen.getByRole("navigation", { name: "Promises in this list" }))
    const names = () => list.getAllByRole("link").map((l) => l.textContent).slice(1)
    expect(names()).toEqual(["Fasor telepítése, Being checked", "Faültetés, Council reports progress"])
    expect(list.getByRole("link", { name: /^Fasor/ })).toHaveAttribute("aria-current", "page")
    await userEvent.click(list.getByRole("link", { name: /^Faültetés/ }))
    await heading("Faültetés")
    // the next topic opens with its promise
    await userEvent.keyboard("{ArrowRight}")
    await heading("Kerékpárút építése")
    expect(names()).toEqual(["Fasor telepítése, Being checked", "Faültetés, Council reports progress", "Kerékpárút építése, Evidence it’s done"])
  })

  it("names no topic where the API knows none", async () => {
    stubApi({ ...META, topics: [] }, [fasor, road])
    renderSite("/promises/5")
    await heading("Fasor telepítése")
    expect(screen.queryByText("Everything else")).toBeNull()
    expect(screen.getByRole("link", { name: /^Kerékpárút/ })).toBeInTheDocument()
  })

  it("keeps the arrow keys and Escape to the open menu", async () => {
    renderSite("/promises/5")
    await heading("Fasor telepítése")
    await userEvent.click(screen.getByRole("button", { name: "Menu" }))
    await screen.findByRole("navigation", { name: "More pages" })
    await userEvent.keyboard("{ArrowRight}{Escape}")
    await waitFor(() => expect(screen.queryByRole("navigation", { name: "More pages" })).toBeNull())
    expect(await heading("Fasor telepítése")).toBeInTheDocument()
  })

  it("closes the menu when the browser goes back", async () => {
    const back = renderSite("/promises")
    await userEvent.click(await link(/^Fasor telepítése/))
    await heading("Fasor telepítése")
    await userEvent.click(screen.getByRole("button", { name: "Menu" }))
    await screen.findByRole("navigation", { name: "More pages" })
    act(() => back())
    expect(await heading("Every promise")).toBeInTheDocument()
    await waitFor(() => expect(screen.queryByRole("navigation", { name: "More pages" })).toBeNull())
    expect(await heading("Every promise")).toHaveFocus()
  })

  it("closes the menu when the window has room for its links, and hands on the focus", async () => {
    let widen = () => {}
    let wide = false
    const small = window.matchMedia
    vi.stubGlobal("matchMedia", (query: string) => ({
      ...small(query),
      get matches() { return wide && query.includes("48rem") },
      addEventListener: (_: string, heard: () => void) => { if (query.includes("48rem")) widen = heard },
    }))
    renderSite("/promises/5")
    await userEvent.click(await screen.findByRole("button", { name: "Menu" }))
    await screen.findByRole("navigation", { name: "More pages" })
    wide = true
    act(() => widen())
    await waitFor(() => expect(screen.queryByRole("navigation", { name: "More pages" })).toBeNull())
    expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "All promises" })).toHaveFocus()
    vi.stubGlobal("matchMedia", small)
  })

  it("goes back with Escape to the list as it was", async () => {
    renderSite("/promises/6?q=kerekpar")
    await heading("Kerékpárút építése")
    await userEvent.keyboard("{Escape}")
    expect(await screen.findByLabelText("Look up a promise")).toHaveValue("kerekpar")
  })

  it("isn't there for a promise nobody confirmed", async () => {
    renderSite("/promises/1")
    expect(await heading("There’s no page 404")).toBeInTheDocument()
    expect(screen.queryByText("Fák ültetése")).toBeNull()
  })

  it("asks the council in a letter the reader can change, which closing it doesn't lose", async () => {
    renderSite("/promises/5")
    await userEvent.click(await screen.findByRole("button", { name: "Ask the council" }))
    const letter = await screen.findByRole("textbox", { name: "Letter" })
    expect(letter).toHaveTextContent("Fasor telepítése 2025-ig")
    await userEvent.type(letter, " Thanks!")
    expect(decodeURIComponent(screen.getByRole("link", { name: "Open in email" }).getAttribute("href")!)).toMatch(/ Thanks!$/)
    await userEvent.click(screen.getByRole("button", { name: "Close" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await userEvent.click(screen.getByRole("button", { name: "Ask the council" }))
    expect((await screen.findByRole<HTMLTextAreaElement>("textbox", { name: "Letter" })).value).toMatch(/ Thanks!$/)
  })

  it("still opens at its address from before the pages had their own", async () => {
    renderSite("/?view=commitment&row=5")
    expect(await heading("Fasor telepítése")).toBeInTheDocument()
  })
})

describe("what changed", () => {
  const change = (over: object) => ({
    id: 1, happened_at: "2026-12-22T10:00:00", kind: "evidence_added", correction: false, promise_id: 5, promise_title: "Fasor telepítése",
    source_title: "Hír", source_url: "https://example.org/news", relationship_before: null, relationship_after: "supporting", reason: null, ...over,
  })
  const corrected = change({ id: 2, kind: "relationship_changed", correction: true, relationship_before: "direct_implementation", reason: "It only announces the work." })
  const stub = (changes: object[]) => stubApi(undefined, [fasor], undefined, undefined, changes)

  it("tells each change with its reason, and leads to the promise and the feed", async () => {
    stub([corrected, change({ promise_id: null, promise_title: "Gone" })])
    renderSite("/what-changed")
    expect(await heading("What changed")).toBeInTheDocument()
    expect(await screen.findByText("It only announces the work.")).toBeInTheDocument()
    expect(screen.getByText("Direct evidence").tagName).toBe("DEL")
    expect(await link("Fasor telepítése")).toHaveAttribute("href", "/promises/5")
    // a promise that is no longer there has no page to go to
    expect(screen.getByRole("heading", { name: "Gone" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Gone" })).toBeNull()
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Follow the feed" })).toHaveAttribute("href", "/api/feed.xml")
  })

  it("says so when nothing changed yet, and leaves the history out of a promise", async () => {
    stub([])
    renderSite("/what-changed")
    expect(await screen.findByRole("heading", { name: "Nothing has changed yet." })).toBeInTheDocument()
    await userEvent.click(screen.getAllByRole("link", { name: "All promises" })[0])
    await userEvent.click(await screen.findByRole("link", { name: /Fasor telepítése/ }))
    await heading("Fasor telepítése")
    expect(screen.queryByRole("heading", { name: "History" })).toBeNull()
  })

  it("is the history on the promise's own page", async () => {
    stub([change({ id: 3, kind: "marked_done", source_title: null, source_url: null }), corrected])
    renderSite("/promises/5")
    const history = within(await screen.findByRole("region", { name: "History" }))
    expect(history.getByText("Marked done")).toBeInTheDocument()
    expect(history.getAllByText("22 December 2026")).toHaveLength(2)
    expect(history.getByText("It only announces the work.")).toBeInTheDocument()
  })
})

describe("what the front page picks out", () => {
  it("only shows the promises that are still in the data, found by any of their mentions", async () => {
    const alsoAs = (row: WorkspaceRow, id: number): WorkspaceRow => ({ ...row, group: [...row.group, { ...row.group[0], id }] })
    stubApi(undefined, [alsoAs(fasor, 646), alsoAs(road, 43)])
    renderSite("/")
    const dip = within(await screen.findByRole("region", { name: "A promise at random" }))
    expect(dip.getByRole("link", { name: /Open it/ })).toHaveAttribute("href", "/promises/5")
    const due = within(screen.getByRole("region", { name: "Due by 2030" }))
    expect(due.getAllByRole("link").map((l) => l.getAttribute("href"))).toEqual(["/promises/6"])
  })

  it("says when a contract behind the picked one was changed", async () => {
    stubApi(undefined, [{ ...fasor, id: 646, contract_changed: true }])
    renderSite("/")
    const dip = within(await screen.findByRole("region", { name: "A promise at random" }))
    expect(dip.getByText("A contract behind this was later amended or cancelled.")).toBeInTheDocument()
  })

  it("keeps the texts written for one council away from another's promises", async () => {
    stubApi({ ...META, place: "Münster" }, [{ ...fasor, id: 646 }, { ...road, id: 43 }])
    renderSite("/")
    await screen.findByRole("heading", { name: "What the council promised" })
    expect(screen.queryByRole("heading", { name: "A promise at random" })).toBeNull()
    expect(screen.queryByRole("heading", { name: "Due by 2030" })).toBeNull()
  })

  it("leaves both out when none of them are", async () => {
    renderSite("/")
    await screen.findByRole("heading", { name: "What the council promised" })
    expect(screen.queryByRole("heading", { name: "A promise at random" })).toBeNull()
    expect(screen.queryByRole("heading", { name: "Due by 2030" })).toBeNull()
  })
})

describe("how it works", () => {
  it("answers the questions, and lets the reader choose the colours", async () => {
    renderSite("/how-it-works")
    expect(await heading("How it works")).toBeInTheDocument()
    const question = screen.getByRole("button", { name: "Why is everything in Hungarian?" })
    await userEvent.click(question)
    expect(question).toHaveAttribute("aria-expanded", "true")
    await userEvent.click(within(screen.getByRole("radiogroup", { name: "Colours" })).getByRole("radio", { name: /dark/i }))
    await waitFor(() => expect(document.documentElement).toHaveClass("dark"))
  })

  it("deals six sentences, and counts the right answers without losing the focus", async () => {
    renderSite("/how-it-works")
    const game = await screen.findByRole("region", { name: "Is this a promise?" })
    // the card before is still on its way out
    const card = () => within(game.querySelector<HTMLElement>(".panel:not([inert], [aria-hidden])")!)
    for (const [i, said] of ["It’s a promise", "It’s a promise", "It’s a promise", "It’s not", "It’s a promise", "It’s not"].entries()) {
      expect(card().getByText(`${i + 1} of 6`)).toBeInTheDocument()
      await userEvent.click(card().getByRole("button", { name: said }))
      // the second is a forecast
      expect(card().getByText(i === 1 ? "Not quite." : "Correct.")).toBeInTheDocument()
      const next = card().getByRole("button", { name: i < 5 ? "Next" : "See the result" })
      expect(next).toHaveFocus()
      await userEvent.click(next)
    }
    expect(card().getByText("5 out of 6")).toBeInTheDocument()
    await userEvent.click(card().getByRole("button", { name: "Again" }))
    expect(card().getByText("1 of 6")).toBeInTheDocument()
  })
})

describe("about", () => {
  it("has an address and a title of its own, and a link in the header", async () => {
    renderSite("/about")
    expect(await heading("I’m Jalol")).toBeInTheDocument()
    expect(document.title).toBe("About · Paper Trail")
    expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "About" })).toHaveAttribute("aria-current", "page")
  })
})

describe("an address nobody knows", () => {
  it("says so and leads back to the desk", async () => {
    renderSite("/nowhere")
    expect(await heading("There’s no page 404")).toBeInTheDocument()
    expect(document.title).toBe("Page not found · Paper Trail")
    await userEvent.click(screen.getByRole("link", { name: "Back to the front page" }))
    expect(await heading("Did the council keep its promises?")).toBeInTheDocument()
  })
})

describe("the pile of pages where there is no page", () => {
  it("can be looked through to the bottom, and put back", async () => {
    stubApi(undefined, [fasor], undefined, { url: "/map.webp", pages: 30, columns: 5, page_width: 100, page_height: 141, marks: [] })
    renderSite("/nowhere")
    // of the four pages picked for it, this strategy only has one
    expect(await screen.findByText("This is page 29.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Look under it" }))
    expect(screen.getByText("It’s not under there either.")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Put them back" }))
    expect(screen.getByText("This is page 29.")).toBeInTheDocument()
  })
})

describe("the animations", () => {
  it("can be stopped and played again, and that is remembered", async () => {
    renderSite("/about")
    await userEvent.click(await screen.findByRole("button", { name: "Stop animations" }))
    expect(document.documentElement).toHaveAttribute("data-still")
    expect(localStorage.getItem("paper-trail.moves")).toBe("off")
    await userEvent.click(screen.getByRole("button", { name: "Play animations" }))
    expect(document.documentElement).not.toHaveAttribute("data-still")
    expect(screen.queryByRole("complementary", { name: "Animations" })).toBeNull()
  })

  it("are off where the device asks for less motion, which is said until the visitor chooses", async () => {
    const plain = window.matchMedia
    vi.stubGlobal("matchMedia", (query: string) => ({ ...plain(query), matches: query.includes("reduce") }))
    renderSite("/about")
    const note = within(await screen.findByRole("complementary", { name: "Animations" }))
    expect(document.documentElement).toHaveAttribute("data-still")
    await userEvent.click(note.getByRole("button", { name: "Play animations" }))
    expect(document.documentElement).not.toHaveAttribute("data-still")
    expect(screen.queryByRole("complementary", { name: "Animations" })).toBeNull()
  })
})

describe("when the promises don't load", () => {
  it.each(["/promises", "/review"])("says so and offers to try again at %s", async (path) => {
    localStorage.setItem("paper-trail:intro-seen", "1")
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }))
    renderSite(path)
    expect(await screen.findByRole("button", { name: "Try again" })).toBeInTheDocument()
  })
})

describe("a browser that won't let the site save anything", () => {
  it("still shows every page", async () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Access is denied for this document.", "SecurityError")
    })
    try {
      renderSite("/")
      expect(await heading("Did the council keep its promises?")).toBeInTheDocument()
    } finally {
      vi.restoreAllMocks()
    }
  })
})
