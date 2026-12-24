import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, render, renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

const success = vi.fn()
vi.mock("sonner", () => ({ toast: { success: (m: string) => success(m), error: vi.fn(), warning: vi.fn() } }))

import { useReviewActions } from "@/api/hooks"
import { JobsWatcher } from "@/components/shell/jobs-watcher"

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } })

describe("JobsWatcher", () => {
  it("reports a search that was over before anything polled the running jobs, once", async () => {
    const job = { id: "j1", kind: "find_evidence", payload: { commitment_id: 3 }, progress: "", created_at: "" }
    vi.stubGlobal("fetch", async (request: Request) => {
      const path = new URL(request.url).pathname
      if (path === "/api/jobs") return json([]) // never seen running
      if (path === "/api/jobs/j1") return json({ ...job, status: "done", result: { links: 0 } })
      return json({ ...job, status: "queued" }) // starting the search
    })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    render(<JobsWatcher />, { wrapper })
    const actions = renderHook(() => useReviewActions(), { wrapper })

    await act(async () => {
      await actions.result.current.findEvidence.mutateAsync(3)
    })
    await vi.waitFor(() => expect(success).toHaveBeenCalledWith("Search done: nothing useful on the official sites."))
    await new Promise((r) => setTimeout(r, 1700)) // a poll later, still once
    expect(success).toHaveBeenCalledTimes(1)
  })
})
