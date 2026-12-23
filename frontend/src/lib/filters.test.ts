import { describe, expect, it } from "vitest"

import type { WorkspaceRow } from "@/api/client"
import { asDay, newSources } from "@/lib/filters"
import { candidate, row } from "@/test/fixtures"

let id = 0
const r = (over: Partial<WorkspaceRow>) => row({ group: [candidate({ id: ++id })], ...over })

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
