import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { ThemeProvider } from "next-themes"
import { MemoryRouter, useNavigate } from "react-router"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { WorkspaceRow } from "@/api/client"
import { TooltipProvider } from "@/components/ui/tooltip"
import { PrefsProvider } from "@/lib/prefs"
import { SiteRoutes } from "@/routes"
import { candidate, row, workspace } from "@/test/fixtures"

const META = {
  deployment: "test", storage: "postgres", embed_model: "hashing", reranker: "none", search_provider: "fixture",
  llm_extraction: false, review_required: false, language_profile_loaded: true,
  language_name: "Hungarian", jurisdictions: [], topics: [{ code: "green", label: "Trees and parks" }], glossary: [{ term: "M", meaning: "measure" }],
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

/** Stub fetch like the API: returns the rows for each stage and records every write. */
function stubApi(meta: object = META, extra: WorkspaceRow[] = [], only?: WorkspaceRow[]) {
  const rows = only ?? [
    row({ kind: "measure", group: [candidate({ id: 1, normalized_title: "Fák ültetése" })] }),
    row({ kind: "measure", stage: "search", group: [candidate({ id: 2, normalized_title: "Napelemek", review_status: "accepted" })] }),
    ...extra,
  ]
  const calls: { method: string; path: string; query: string; body?: unknown }[] = []
  vi.stubGlobal("fetch", async (input: Request) => {
    const url = new URL(input.url)
    calls.push({ method: input.method, path: url.pathname, query: url.search, body: input.method === "POST" ? await input.clone().json().catch(() => undefined) : undefined })
    if (url.pathname === "/api/meta") return json(meta)
    if (url.pathname === "/api/jobs") return json([])
    if (url.pathname === "/api/workspace") {
      const stage = url.searchParams.get("stage") ?? "all"
      const shownRows = rows.filter((r) => stage === "all" || r.stage === stage)
      // two headings wait out of sight until asked for
      const asked = url.searchParams.get("headings") === "true"
      return json({ ...workspace(rows), rows: shownRows, hidden_headings: asked ? {} : { objective: 2 } })
    }
    if (url.pathname === "/api/candidates/bulk") return json({ accepted: 1, rejected: 0 })
    if (url.pathname.endsWith("/accept")) return json({ commitment_id: 10 })
    return json({ detail: "not stubbed" }, 404)
  })
  return calls
}

function renderPage(path = "/review?stage=all") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  let back = () => {}
  const Back = () => {
    const navigate = useNavigate()
    back = () => void navigate(-1)
    return null
  }
  render(
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <QueryClientProvider client={client}>
        <PrefsProvider>
          <TooltipProvider>
            <MemoryRouter initialEntries={[path]}>
              <SiteRoutes />
              <Back />
            </MemoryRouter>
          </TooltipProvider>
        </PrefsProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  )
  return () => back()
}

describe("WorkspacePage", () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem("paper-trail:intro-seen", "1")
  })

  it("shows the stage counts and the commitments the API returns", async () => {
    stubApi()
    renderPage()
    expect(await screen.findByRole("button", { name: "Fák ültetése" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Napelemek" })).toBeInTheDocument()
    // the stages run along the top, each with its count
    expect(screen.getByRole("tab", { name: "Confirm 1" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Search 1" })).toBeInTheDocument()
  })

  it("asks the server for the stage you pick, because filtering lives on the server", async () => {
    const calls = stubApi()
    renderPage()
    await screen.findByRole("button", { name: "Fák ültetése" })
    await userEvent.click(screen.getByRole("tab", { name: /^Search/ }))
    await waitFor(() => expect(screen.queryByRole("button", { name: "Fák ültetése" })).not.toBeInTheDocument())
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
    await userEvent.click(screen.getByRole("button", { name: "Confirm 1", hidden: true }))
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
    expect(await screen.findByText(/so it can't be confirmed/)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Confirm" })).toBeDisabled()
    await userEvent.keyboard("c")
    expect(calls.filter((c) => c.method === "POST")).toEqual([])
  })

  it("names the page and says how many rows are listed", async () => {
    stubApi()
    renderPage("/review?stage=search")
    await screen.findByRole("button", { name: "Napelemek" })
    expect(document.title).toBe("To search · Review · test · Paper Trail")
    expect(screen.getByText("1 promise listed")).toHaveAttribute("role", "status")
  })

  it("opens a row over the list where the window is too short for both", async () => {
    const real = window.matchMedia
    vi.stubGlobal("matchMedia", (query: string) => ({ ...real(query), matches: query.includes("height") }))
    stubApi()
    renderPage()
    const open = await screen.findByRole("button", { name: "Fák ültetése" })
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
    const scrolled = () => [...document.querySelectorAll("aside [data-slot=desk-pair], aside [data-slot=desk-pair] > *")]
    for (const el of scrolled()) el.scrollTop = 300
    await userEvent.keyboard("j")
    await screen.findByRole("heading", { name: /Napelemek/ })
    expect(scrolled().map((el) => el.scrollTop)).toEqual([0, 0, 0])
  })

  it("asks the server for every kind, whatever the list shows", async () => {
    const calls = stubApi()
    renderPage()
    await screen.findByRole("button", { name: "Fák ültetése" })
    // the kind filter lives in the client, so the server is always asked for all kinds
    expect(calls.filter((c) => c.path === "/api/workspace").every((c) => c.query.includes("type=all"))).toBe(true)
  })

  it("lists the keyboard shortcuts on ?", async () => {
    stubApi()
    renderPage()
    await screen.findByRole("button", { name: "Fák ültetése" })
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
    await screen.findByRole("button", { name: "Fák ültetése" })
    const box = screen.getByRole("searchbox", { name: "Search promises" })
    box.focus()
    await userEvent.keyboard("jc")
    expect(box).toHaveValue("jc")
    expect(calls.filter((c) => c.method === "POST")).toEqual([])
  })

  it("is read-only until the review key is saved, when the deployment asks for one", async () => {
    const calls = stubApi({ ...META, review_required: true })
    renderPage()
    expect(await screen.findByText("Read-only")).toBeInTheDocument()
    // the first row opens by itself, with its decision buttons switched off
    expect(await screen.findByRole("button", { name: "Confirm" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Reject" })).toBeDisabled()
    await userEvent.keyboard("c")
    expect(calls.filter((c) => c.method === "POST")).toEqual([])
  })
})

describe("WorkspacePage, an older link to a row", () => {
  beforeEach(() => localStorage.setItem("paper-trail:intro-seen", "1"))

  it("keeps the stage you pick, even with a row open", async () => {
    stubApi()
    renderPage("/review?stage=search&row=2")
    await screen.findByRole("button", { name: "Napelemek" })
    await userEvent.click(screen.getByRole("tab", { name: /^Confirm/ }))
    expect(await screen.findByRole("tab", { name: /^Confirm/ })).toHaveAttribute("aria-selected", "true")
  })

  it("opens the row whatever its stage, looking in every stage", async () => {
    const calls = stubApi()
    renderPage("/?row=2")
    // row 2 waits in Search, not in the default Confirm
    expect(await screen.findByRole("button", { name: "Napelemek" })).toBeInTheDocument()
    expect(calls.some((c) => c.path === "/api/workspace" && c.query.includes("stage=all"))).toBe(true)
  })
})

describe("WorkspacePage, the review without a stage in its address", () => {
  beforeEach(() => localStorage.setItem("paper-trail:intro-seen", "1"))

  it("opens on the first stage with something waiting, and lets you pick an empty one", async () => {
    stubApi(META, [], [row({ kind: "measure", stage: "search", group: [candidate({ id: 2, normalized_title: "Napelemek", review_status: "accepted" })] })])
    renderPage("/review")
    expect(await screen.findByRole("button", { name: "Napelemek" })).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Search 1" })).toHaveAttribute("aria-selected", "true")
    await userEvent.click(screen.getByRole("tab", { name: "Confirm 0" }))
    expect(await screen.findByText("Nothing to show here.")).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Confirm 0" })).toHaveAttribute("aria-selected", "true")
  })
})

describe("WorkspacePage, the first time and the overview", () => {
  beforeEach(() => localStorage.clear())

  it("introduces itself once, on a first visit, and can show the reader around", async () => {
    stubApi()
    renderPage("/")
    const intro = await screen.findByRole("dialog", { name: "Is the strategy being delivered?" })
    await userEvent.click(within(intro).getByRole("button", { name: "Show me around" }))
    // the step is a dialog named by its own heading, so it reads on its own. (hidden: jsdom never
    // finishes the intro's closing animation, so the page behind it stays marked hidden here)
    const heading = await screen.findByRole("heading", { name: "Two pages, one record", hidden: true })
    expect(heading.closest("[role=dialog]")).toHaveAttribute("aria-labelledby", heading.id)
    expect(localStorage.getItem("paper-trail:intro-seen")).toBe("1")
  })

  it("opens on the overview, which leads to the review", async () => {
    localStorage.setItem("paper-trail:intro-seen", "1")
    stubApi()
    renderPage("/")
    expect(await screen.findByRole("link", { name: "Promises" })).toHaveAttribute("aria-current", "page")
    expect(await screen.findByRole("heading", { name: "Is the strategy being delivered?" })).toBeInTheDocument()
    expect(await screen.findByText("show progress")).toBeInTheDocument()
    await userEvent.click(screen.getByRole("link", { name: "Review" }))
    expect(await screen.findByRole("tab", { name: "Confirm 1" })).toHaveAttribute("aria-selected", "true")
    expect(screen.getByRole("link", { name: "Review" })).toHaveAttribute("aria-current", "page")
  })
})

/** A confirmed commitment with one confirmed source. */
function tracked(id: number, title: string, over: Partial<WorkspaceRow>, confirmedAt: string | null): WorkspaceRow {
  const commitment = { id: 100 + id, candidate_id: id, title, searched_at: "2026-12-03T09:00:00Z" }
  const evidence = {
    id: 1000 + id, url: "https://example.org/news", title: `Hír: ${title}`, publisher: "Municipality", published_on: "2026-11-02",
    snippet: "A munka elkezdődött.", polarity: "affirmative", flags: [], procurement_ids: [],
  }
  return row({
    stage: "done", verdict: "progress", evidence: 1, searched: true,
    group: [candidate({ id, normalized_title: title, review_status: "accepted", source_excerpt: `${title} 2025-ig` })],
    commitments: [commitment],
    trail: [{
      commitment, evidence: [evidence], relationships: ["direct_implementation"], confirmed_at: [confirmedAt], budgets: [],
      status: "in_implementation", status_excerpt: null, gaps: [], financial_states: [], financially_executed: false, findings: [],
    }],
    ...over,
  } as unknown as Partial<WorkspaceRow>)
}

describe("a commitment to follow", () => {
  beforeEach(() => localStorage.setItem("paper-trail:intro-seen", "1"))
  const late = tracked(5, "Fasor telepítése", { deadline: "passed", deadline_year: 2025 }, "2026-12-10T10:00:00")
  const soon = tracked(6, "Kerékpárút építése", { deadline: "soon", deadline_year: 2027 }, null)

  it("narrows the overview by deadline and by what changed, and opens the commitment's page", async () => {
    stubApi(META, [late, soon])
    renderPage("/promises")
    // a part of the bar explains itself, from the keyboard as well as on hover
    const part = await screen.findByRole("button", { name: "Evidence of progress: 2" })
    part.focus()
    await userEvent.keyboard("{Enter}")
    expect(await screen.findByRole("dialog", { name: "Evidence of progress" })).toHaveTextContent("2 of 2 commitments")
    await userEvent.keyboard("{Escape}")

    await userEvent.click(await screen.findByRole("button", { name: /^Due this year or next/ }))
    expect(screen.getByRole("link", { name: "Kerékpárút építése" })).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Fasor telepítése" })).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Show all" }))

    fireEvent.change(screen.getByLabelText("Evidence confirmed on or after"), { target: { value: "2026-12-01" } })
    expect(await screen.findByText("1 commitment gained 1 confirmed source.")).toBeInTheDocument()
    // the one confirmed before dates were kept is said to be uncounted, not taken for old
    expect(screen.getByText("1 more source has no confirmation date")).toBeInTheDocument()
    expect(screen.queryByRole("link", { name: "Kerékpárút építése" })).toBeNull()

    await userEvent.click(screen.getByRole("link", { name: "Fasor telepítése" }))
    expect(await screen.findByRole("heading", { name: "Fasor telepítése", level: 1 })).toHaveFocus()
  })

  it("opens an address with filters and a search on just those promises", async () => {
    const green = { ...soon, topic: "green" } as WorkspaceRow
    const calls = stubApi(META, [late, green])
    renderPage("/promises?topic=green&by=2027&q=fa")
    expect(await screen.findByRole("heading", { name: "Trees and parks · By 2027 · “fa” 1" })).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Kerékpárút építése" })).toHaveAttribute("href", "/promises/6")
    expect(screen.queryByRole("link", { name: "Fasor telepítése" })).toBeNull()
    expect(screen.getByRole("searchbox")).toHaveValue("fa")
    // what a search finds is the server's to say
    expect(calls.some((c) => c.path === "/api/workspace" && c.query.includes("q=fa"))).toBe(true)

    await userEvent.click(screen.getByRole("button", { name: "Show all" }))
    expect(await screen.findByRole("link", { name: "Fasor telepítése" })).toBeInTheDocument()
    expect(screen.getByRole("searchbox")).toHaveValue("")
  })

  it("keeps the review's search out of the promises, and brings it back with Back", async () => {
    stubApi(META, [late])
    const back = renderPage("/review?stage=all&q=fa")
    expect(await screen.findByRole("searchbox")).toHaveValue("fa")
    await userEvent.click(screen.getByRole("link", { name: "Promises" }))
    expect(await screen.findByRole("link", { name: "Fasor telepítése" })).toBeInTheDocument()
    expect(screen.getByRole("searchbox")).toHaveValue("")
    act(() => back())
    await waitFor(() => expect(screen.getByRole("searchbox")).toHaveValue("fa"))
  })

  it("still opens the addresses from before the pages had their own", async () => {
    stubApi(META, [late])
    renderPage("/?view=commitment&row=5")
    expect(await screen.findByRole("heading", { name: "Fasor telepítése", level: 1 })).toBeInTheDocument()
  })

  it("shows a linked commitment with its quote and its confirmed source, without the introduction", async () => {
    localStorage.clear()
    stubApi(META, [late])
    renderPage("/promises/5")
    expect(await screen.findByRole("heading", { name: "Fasor telepítése" })).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(screen.getByText("Fasor telepítése 2025-ig")).toBeInTheDocument()
    expect(screen.getByText("Deadline 2025 passed")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /^example.org: Hír: Fasor telepítése/ })).toHaveAttribute("href", "https://example.org/news")
    expect(screen.getByText("A munka elkezdődött.")).toBeInTheDocument()
    await waitFor(() => expect(document.title).toBe("Fasor telepítése · test · Paper Trail"))
  })

  it("has no page for a promise nobody confirmed", async () => {
    stubApi()
    renderPage("/promises/1")
    expect(await screen.findByRole("heading", { name: "No confirmed promise here" })).toBeInTheDocument()
    expect(screen.queryByText("Fák ültetése")).toBeNull()
  })
})
