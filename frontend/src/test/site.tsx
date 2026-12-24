/** The whole site on a stubbed API, for tests that go from page to page. */

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render } from "@testing-library/react"
import { ThemeProvider } from "next-themes"
import { MemoryRouter, useNavigate } from "react-router"
import { vi } from "vitest"

import type { WorkspaceRow } from "@/api/client"
import { TooltipProvider } from "@/components/ui/tooltip"
import { PrefsProvider } from "@/lib/prefs"
import { SiteRoutes } from "@/routes"
// loaded ahead, so the first test doesn't wait for it
import "@/pages/workspace-page"
import { candidate, row, workspace } from "@/test/fixtures"

export const META = {
  deployment: "test", storage: "postgres", embed_model: "hashing", reranker: "none", search_provider: "fixture",
  llm_extraction: false, review_required: false, language_profile_loaded: true,
  language_name: "Hungarian", jurisdictions: [], topics: [{ code: "green", label: "Trees and parks" }], glossary: [{ term: "M", meaning: "measure" }],
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

/** Stub fetch like the API: returns the rows for each stage and records every write. */
export function stubApi(meta: object = META, extra: WorkspaceRow[] = [], only?: WorkspaceRow[], map?: object | Promise<object>, changes: object[] = []) {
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
    if (map && url.pathname === "/api/documents/1/map") return json(await map)
    if (/^\/api\/(changes|promises\/\d+\/changes)$/.test(url.pathname)) return json(changes)
    if (url.pathname === "/api/jobs") return json([])
    if (url.pathname === "/api/workspace") {
      const stage = url.searchParams.get("stage") ?? "all"
      const shownRows = rows.filter((r) => stage === "all" || r.stage === stage)
      // two headings wait out of sight until asked for
      const asked = url.searchParams.get("headings") === "true"
      return json({ ...workspace(rows), rows: shownRows, hidden_headings: asked ? {} : { objective: 2 } })
    }
    if (url.pathname === "/api/candidates/bulk") return json({ accepted: 1, rejected: 0 })
    if (/^\/api\/(links\/\d+\/decide|candidates\/\d+\/reject)$/.test(url.pathname)) return json({})
    if (url.pathname.endsWith("/accept")) return json({ commitment_id: 10 })
    if (url.pathname.endsWith("/done")) return json({ done_at: null })
    return json({ detail: "not stubbed" }, 404)
  })
  return calls
}

export function renderSite(path: string) {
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
            {/* as in App: what is set together is drawn together */}
            <MemoryRouter initialEntries={[path]} useTransitions={false}>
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

/** A confirmed promise with one confirmed source that shows it. */
export function tracked(id: number, title: string, over: Partial<WorkspaceRow>, confirmedAt: string | null = null): WorkspaceRow {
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
      commitment, evidence: [evidence], relationships: ["direct_implementation"], link_ids: [2000 + id], confirmed_at: [confirmedAt], saved_copies: [null], budgets: [],
      gaps: [], financial_states: [], financially_executed: false, findings: [],
    }],
    ...over,
  } as unknown as Partial<WorkspaceRow>)
}
