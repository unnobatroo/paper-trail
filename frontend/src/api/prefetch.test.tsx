import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook } from "@testing-library/react"
import type { ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"

import { highlightQuery, usePrefetchSourcePages } from "@/api/hooks"

describe("usePrefetchSourcePages", () => {
  it("fetches the coming mentions' highlights into the cache, once each", async () => {
    const asked: string[] = []
    vi.stubGlobal("fetch", async (request: Request) => {
      const path = new URL(request.url).pathname
      asked.push(path)
      const id = path.split("/")[3]
      return new Response(JSON.stringify({ page: 1, found: true, boxes: [], image_url: `/img/${id}` }), {
        headers: { "content-type": "application/json" },
      })
    })
    const client = new QueryClient()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { rerender } = renderHook(({ ids }) => usePrefetchSourcePages(ids), { wrapper, initialProps: { ids: [7, 8] } })

    await vi.waitFor(() => expect(client.getQueryData(highlightQuery(8).queryKey)).toBeDefined())
    expect(client.getQueryData(highlightQuery(7).queryKey)?.image_url).toBe("/img/7")
    // the same list again (a new array) does not ask twice
    rerender({ ids: [7, 8] })
    expect(asked).toEqual(["/api/candidates/7/highlight", "/api/candidates/8/highlight"])
  })
})
