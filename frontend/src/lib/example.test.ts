import { describe, expect, it } from "vitest"

import { chooseExample, lookedUp } from "@/lib/example"
import type { Result } from "@/lib/results"
import { candidate, promise } from "@/test/fixtures"
import { tracked } from "@/test/site"

const proven = (id: number, over = {}) => promise(id, { row: tracked(id, "Fasor", {}), result: "progress", ...over })

describe("chooseExample", () => {
  it("takes one with proof, and its source", () => {
    const { promise: p, proof } = chooseExample([promise(1), proven(2)])
    expect([p?.id, proof?.ev.id]).toEqual([2, 1002])
  })

  it("shows no proof while there is none, even beside a confirmed source", () => {
    expect(chooseExample([promise(1, { mention: candidate({ excerpt_on_page: false }) }), promise(2)])).toMatchObject({ promise: { id: 2 }, proof: undefined })
    expect(chooseExample([proven(1, { result: "gap" })]).proof).toBeUndefined()
  })

  it("never takes the council's own word for proof", () => {
    const own = (id: number, result: Result) => {
      const p = proven(id, { result })
      p.row.trail[0].evidence[0].progress_report = true
      return p
    }
    expect(chooseExample([own(1, "reported"), own(2, "done"), proven(3)])).toMatchObject({ promise: { id: 3 }, proof: { ev: { id: 1003 } } })
    expect(chooseExample([own(1, "reported"), own(2, "done")]).proof).toBeUndefined()
  })

  it("takes one with a name to look up, and with a contract that still stands, when it can", () => {
    const code = proven(1, { title: "KEHOP-1.2.1-18-2018-00011 Klímastratégia" })
    const cancelled = proven(2, { row: tracked(2, "Fasor", { contract_changed: true }) })
    expect(chooseExample([code, cancelled, proven(3, { title: "500 fa ültetése" })]).promise?.id).toBe(3)
    expect(chooseExample([code]).promise?.id).toBe(1)
    expect(chooseExample([code, proven(4, { title: "CO2 kibocsátás csökkentése" })]).promise?.id).toBe(4)
    expect(chooseExample([proven(5, { title: "M1.2.2 Fasor" }), proven(6, { title: "Fasor" })]).promise?.id).toBe(6)
  })

  it("does without promises", () => expect(chooseExample([]).promise).toBeUndefined())
})

describe("lookedUp", () => {
  it("is the start of the title as someone would type it", () => {
    expect(lookedUp(promise(1, { title: "Fák, bokrok és cserjék, ültetése" }))).toBe("fák, bokrok és cserjék")
    expect(lookedUp(undefined)).toBe("")
  })
})
