import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it } from "vitest"

import type { TrailRow } from "@/api/client"
import { RecordedSources } from "@/components/promise/recorded-sources"
import { PrefsProvider } from "@/lib/prefs"
import { tracked } from "@/test/site"

const trail = (count: number): TrailRow => {
  const [one] = tracked(1, "Zöld udvarok", {}).trail
  const each = <T,>(of: (n: number) => T): T[] => Array.from({ length: count }, (_, i) => of(i + 1))
  return {
    ...one,
    evidence: each((n) => ({ ...one.evidence[0], title: `Source ${n}`, snippet: `Passage ${n}`, published_on: `2024-01-0${n}` })),
    relationships: each(() => "budget"),
    link_ids: each((n) => n),
    confirmed_at: each(() => null),
    saved_copies: each(() => null),
  }
}

const show = (count: number) =>
  render(<QueryClientProvider client={new QueryClient()}><PrefsProvider><RecordedSources t={trail(count)} /></PrefsProvider></QueryClientProvider>)

it("opens one at a time, at first the one that shows the most, and none is lost from sight", async () => {
  show(5)
  expect(screen.getAllByText(/^Passage/).map((p) => p.textContent)).toEqual(["Passage 1"])
  await userEvent.click(screen.getByRole("button", { name: /^Source 4/ }))
  await waitFor(() => expect(screen.getAllByText(/^Passage/).map((p) => p.textContent)).toEqual(["Passage 4"]))
  expect(screen.getAllByRole("article")).toHaveLength(5)
  expect(screen.getByRole("button", { name: /^Source 4/ })).toHaveFocus()
})
