import { describe, expect, it } from "vitest"

import { chooseExample, lookedUp } from "@/lib/example"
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

  it("does without promises", () => expect(chooseExample([]).promise).toBeUndefined())
})

describe("lookedUp", () => {
  it("is the start of the title as someone would type it", () => {
    expect(lookedUp(promise(1, { title: "Fák, bokrok és cserjék, ültetése" }))).toBe("fák, bokrok és cserjék")
    expect(lookedUp(undefined)).toBe("")
  })
})
