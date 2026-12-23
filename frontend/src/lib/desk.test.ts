import { describe, expect, it } from "vitest"

import { chooseForDesk } from "@/lib/desk"
import { promise } from "@/test/fixtures"

const ids = (...args: Parameters<typeof chooseForDesk>) => chooseForDesk(...args).map((p) => p.id)
const LINE = { x: 0.1, y: 0.3, w: 0.8, h: 0.02 }

describe("chooseForDesk", () => {
  it("takes other topics first, then fills up from other pages", () => {
    const all = [promise(1), promise(2), promise(3, { topic: "energy" }), promise(4, { page: 1 })]
    expect(ids(all, 2)).toEqual([1, 3])
    expect(ids(all, 5)).toEqual([1, 3, 2])
  })

  it("leaves out what wouldn't look right: no marked sentence, too long a one, or a title that isn't one", () => {
    const odd = [
      promise(1, { lines: [] }),
      promise(2, { lines: Array(7).fill(LINE) }),
      promise(3, { title: "KLÍMABARÁT VÁROS" }),
      promise(4, { title: "Fák ültetése, valamint a" + " további".repeat(6) }),
      promise(5, { title: "Az alábbi célok:" }),
      promise(6, { title: "2030-as célok a kerületben" }),
    ]
    expect(ids(odd, 5)).toEqual([])
  })

  it("doesn't look at what the record says, nor at the order the promises come in", () => {
    const all = [promise(1, { topic: "a" }), promise(2, { topic: "b" }), promise(3, { topic: "c" })]
    const kept = all.map((p) => ({ ...p, result: "done" as const })).reverse()
    expect(ids(kept, 2)).toEqual(ids(all, 2))
  })

  it("has nothing to show without promises", () => expect(ids([], 5)).toEqual([]))
})
