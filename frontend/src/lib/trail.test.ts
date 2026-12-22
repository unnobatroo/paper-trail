import { describe, expect, it } from "vitest"

import type { TrailRow } from "@/api/client"
import { completedOn, countedSources, inDateOrder, siteOf } from "@/lib/trail"

const source = (id: number, published_on: string | null, status_hint = "unknown") => ({ id, published_on, status_hint })

/** A trail of sources, each with the relationship a person gave it. */
const trail = (...sources: [ReturnType<typeof source>, string][]) =>
  ({ evidence: sources.map(([ev]) => ev), relationships: sources.map(([, r]) => r), confirmed_at: sources.map(([ev]) => `2026-12-0${ev.id}`) }) as unknown as TrailRow

describe("a trail's sources", () => {
  const t = trail(
    [source(1, null), "supporting"],
    [source(2, "2025-03-01", "completed"), "direct_implementation"],
    [source(3, "2024-01-01"), "budget"],
    [source(4, "2023-01-01", "completed"), "probably_unrelated"],
  )

  it("run by the day they were published, undated last, unrelated apart, each keeping what was said of it", () => {
    const { counted, unrelated } = inDateOrder(t)
    expect(counted.map((s) => [s.ev.id, s.bucket, s.confirmedAt])).toEqual([
      [3, "Budget", "2026-12-03"],
      [2, "Direct evidence", "2026-12-02"],
      [1, "Supporting", "2026-12-01"],
    ])
    expect(unrelated.map((s) => s.ev.id)).toEqual([4])
    expect(countedSources(t)).toBe(3)
  })

  it("date the completion by a related source only", () => {
    expect(completedOn([t])).toBe("2025-03-01")
    expect(completedOn([trail([source(4, "2023-01-01", "completed"), "probably_unrelated"])])).toBeUndefined()
  })
})

describe("siteOf", () => {
  it("is the site's name, or the address itself when it isn't one", () => {
    expect(siteOf("https://www.jozsefvaros.hu/hirek/1")).toBe("jozsefvaros.hu")
    expect(siteOf("nowhere")).toBe("nowhere")
  })
})
