import { describe, expect, it } from "vitest"

import { sideOf, slides, viewOf } from "@/lib/view"

describe("viewOf", () => {
  it("knows every page by its address", () => {
    expect(["/", "/promises", "/promises/5", "/what-changed", "/how-it-works", "/about", "/login", "/abouts"].map(viewOf)).toEqual(["front", "list", "promise", "changed", "how", "about", "login", "lost"])
  })
})

describe("a page", () => {
  it("slides to and from the pages of text only: between the others the strategy's pages fly", () => {
    expect(slides("front", "how")).toBe(true)
    expect(slides("about", "promise")).toBe(true)
    expect(slides("list", "promise")).toBe(false)
    expect(slides("how", "how")).toBe(false)
  })

  it("comes from the side it has in the header", () => {
    expect(sideOf("front", "about")).toBe("on")
    expect(sideOf("about", "how")).toBe("back")
  })
})
