import { describe, expect, it } from "vitest"

import type { WorkspaceRow } from "@/api/client"
import { percent, summarise, verdictOf } from "@/lib/overview"
import { candidate, row } from "@/test/fixtures"

const trail = (status: string) => [{ status }] as unknown as WorkspaceRow["trail"]
let id = 0
const r = (over: Partial<WorkspaceRow>) => row({ group: [candidate({ id: ++id })], ...over })

describe("verdictOf", () => {
  it("counts only evidence a person confirmed: a suggestion is open work, never progress", () => {
    expect(verdictOf(r({ stage: "review" }))).toBe("review")
    expect(verdictOf(r({ stage: "done", evidence: 2, trail: trail("in_implementation") }))).toBe("progress")
    expect(verdictOf(r({ stage: "review", evidence: 1, trail: trail("completed") }))).toBe("done")
  })

  it("tells a searched silence apart from never searched, and leaves out what has nothing to look for", () => {
    expect(verdictOf(r({ stage: "done" }))).toBe("gap")
    expect(verdictOf(r({ stage: "search" }))).toBe("unsearched")
    expect(verdictOf(r({ stage: "done", searchable: false }))).toBeNull()
    expect(verdictOf(r({ stage: "confirm" }))).toBeNull()
    expect(verdictOf(r({ stage: "rejected" }))).toBeNull()
  })
})

describe("summarise", () => {
  it("runs from promises read to confirmed evidence, headings and rejections left out", () => {
    const s = summarise([
      r({ stage: "confirm" }),
      r({ stage: "confirm", heading: true }),
      r({ stage: "rejected" }),
      r({ stage: "search" }),
      r({ stage: "done" }),
      r({ stage: "done", evidence: 1, trail: trail("completed") }),
      r({ stage: "done", searchable: false }),
    ])
    expect(s).toMatchObject({ read: 5, confirmed: 4, untrackable: 1, tracked: 3, searched: 2, evidenced: 1 })
    expect(s.counts).toEqual({ done: 1, progress: 0, gap: 1, review: 0, unsearched: 1 })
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
