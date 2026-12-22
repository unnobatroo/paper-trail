import { describe, expect, it } from "vitest"

import type { WorkspaceRow } from "@/api/client"
import { asDay, newSources, percent, summarise } from "@/lib/overview"
import { candidate, row } from "@/test/fixtures"

let id = 0
const r = (over: Partial<WorkspaceRow>) => row({ group: [candidate({ id: ++id })], ...over })

describe("summarise", () => {
  it("runs from promises read to confirmed evidence, headings and rejections left out", () => {
    // the verdicts come from the API; the overview only counts them
    const s = summarise([
      r({ stage: "confirm" }),
      r({ stage: "confirm", heading: true }),
      r({ stage: "rejected" }),
      r({ stage: "search", verdict: "unsearched" }),
      r({ stage: "done", verdict: "gap", searched: true }),
      r({ stage: "done", verdict: "done", evidence: 1, searched: true }),
      // a match to review, but a part of the row still unsearched: not searched in full
      r({ stage: "review", verdict: "review" }),
      r({ stage: "done", verdict: null }), // nothing to look for
    ])
    expect(s).toMatchObject({ read: 6, confirmed: 5, untrackable: 1, tracked: 4, searched: 2, evidenced: 1 })
    expect(s.counts).toEqual({ done: 1, progress: 0, gap: 1, review: 1, unsearched: 1 })
  })
})

describe("percent", () => {
  it("says a sliver is a sliver, not nothing", () => {
    expect(percent(0, 10)).toBe("0%")
    expect(percent(1, 253)).toBe("<1%")
    expect(percent(1, 2)).toBe("50%")
    expect(percent(1, 0)).toBe("0%")
  })
})

describe("asDay", () => {
  it("takes a day and nothing else", () => {
    expect(asDay("2026-12-01")).toBe("2026-12-01")
    for (const other of [null, "", "yesterday", "2026-13-01", "2026-12-01T00:00:00Z"]) expect(asDay(other)).toBe("")
  })
})

describe("newSources", () => {
  it("counts sources confirmed on or after the day, never one without a date", () => {
    const trail = [{ confirmed_at: ["2026-11-30T12:00:00", "2026-12-01T00:00:00", "2026-12-05T09:00:00", null] }]
    expect(newSources(r({ trail: trail as WorkspaceRow["trail"] }), "2026-12-01")).toBe(2)
  })
})
