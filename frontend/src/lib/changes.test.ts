import { expect, it } from "vitest"

import { byDay, type Change } from "@/lib/changes"

const at = (id: number, happened_at: string) => ({ id, happened_at }) as Change

it("puts changes under their day, both in the order they came", () => {
  const days = byDay([at(3, "2026-12-22T14:00:00"), at(2, "2026-12-22T09:00:00"), at(1, "2026-12-18T09:00:00")])
  expect(days.map(([day, changes]) => [day, changes.map((c) => c.id)])).toEqual([["22 December 2026", [3, 2]], ["18 December 2026", [1]]])
})
