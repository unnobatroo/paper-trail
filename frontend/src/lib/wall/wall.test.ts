import { describe, expect, it } from "vitest"

import { arrange } from "@/lib/wall/arrange"
import { overlap, type Box } from "@/lib/wall/box"
import { inGroups, pageGrid } from "@/lib/wall/layout"
import { directionOf, nearest } from "@/lib/wall/nearest"
import { promise } from "@/test/fixtures"

const MAP = { document_id: 1, image_url: "/map", pages: 175, columns: 14, page_width: 300, page_height: 424, marks: [] }
const ROOM = { width: 1360, height: 630 }
const numbers = (n: number, from = 1) => Array.from({ length: n }, (_, i) => from + i)
const inside = (b: Box, room: { width: number; height: number }) =>
  b.x >= -0.01 && b.y >= -0.01 && b.x + b.width <= room.width + 0.01 && b.y + b.height <= room.height + 0.01
const apart = (boxes: Box[]) => boxes.every((a, i) => boxes.slice(i + 1).every((b) => !overlap(a, b)))

describe("the pages", () => {
  it("fill the width and fit the window, none over another", () => {
    const grid = pageGrid(MAP, ROOM, false)
    const pages = numbers(MAP.pages).map(grid.page)
    expect(grid.height).toBeLessThanOrEqual(ROOM.height)
    expect(pages.every((p) => inside(p, { ...ROOM, height: grid.height }))).toBe(true)
    expect(apart(pages)).toBe(true)
  })

  it("stand eleven to a row on a phone, however tall that gets", () => {
    const grid = pageGrid(MAP, { width: 362, height: 500 }, true)
    expect(grid.page(12).y).toBeGreaterThan(grid.page(11).y)
    expect(grid.height).toBeGreaterThan(500)
  })

  it("stay large enough to see in a window as low as a phone held sideways", () => {
    const { page, height } = arrange("pages", { promises: [], topics: [], map: MAP, room: { width: 816, height: 120 } })
    expect(page!(1).width).toBeGreaterThan(28)
    expect(height).toBe(420)
  })
})

describe("the promises on their pages", () => {
  const at = (id: number, y: number) => promise(id, { page: 3, lines: [{ x: 0.1, y, w: 0.8, h: 0.02 }] })
  const plan = arrange("pages", { promises: [at(1, 0.6), at(2, 0.2), promise(3, { lines: [] })], topics: [], map: MAP, room: ROOM })

  it("share the page between them, from halfway to the next", () => {
    const [upper, lower] = [plan.places.get(2)!.target, plan.places.get(1)!.target]
    const page = plan.page!(3)
    expect(upper.y).toBeCloseTo(page.y)
    expect(upper.y + upper.height).toBeCloseTo(lower.y)
    expect(lower.y + lower.height).toBeCloseTo(page.y + page.height)
  })

  it("have no place when their sentence isn't known", () => expect(plan.places.has(3)).toBe(false))
})

describe("the promises in groups", () => {
  // nothing kept, one, most of them, or a wall of one kind
  it.each([[[250]], [[249, 1]], [[137, 112, 1]], [[200, 30, 19, 1]], [[1]], [[50, 50, 50, 50, 50]]])("all have a tile of their own with %j", (sizes) => {
    let from = 1
    const groups = sizes.map((n, i) => {
      const ids = numbers(n, from)
      from += n
      return { key: String(i), label: "", ids }
    })
    for (const [room, narrow] of [[ROOM, false], [{ width: 362, height: 900 }, true]] as const) {
      const { places, groups: placed } = inGroups(groups, room, narrow)
      const tiles = [...places.values()].map((p) => p.mark)
      expect(tiles).toHaveLength(from - 1)
      expect(tiles.every((t) => inside(t, room) && t.width > 4 && t.height > 4)).toBe(true)
      expect(apart(tiles)).toBe(true)
      // and its name has room
      expect(Math.min(...placed.map((g) => g.width))).toBeGreaterThan(narrow ? 90 : 120)
    }
  })

  it("leave out empty groups, and hang by topic or result without a map", () => {
    const promises = [promise(1), promise(2, { topic: "water", result: "done" })]
    const topics = [{ code: "green", label: "Trees" }, { code: "water", label: "Water" }, { code: "heat", label: "Heat" }]
    const keys = (by: "topics" | "results") => arrange(by, { promises, topics, room: ROOM }).groups.map((g) => g.key).sort()
    expect(keys("topics")).toEqual(["green", "water"])
    expect(keys("results")).toEqual(["done", "gap"])
  })
})

describe("nearest", () => {
  const box = (x: number, y: number, width = 10, height = 10): Box => ({ x, y, width, height })
  const boxes = new Map([["a", box(0, 0)], ["b", box(20, 0)], ["c", box(12, 14)], ["d", box(0, 40)]])

  it("goes straight ahead before off to the side, and nowhere past the edge", () => {
    expect(nearest(boxes, "a", "right")).toBe("b")
    expect(nearest(boxes, "a", "down")).toBe("d")
    expect(nearest(boxes, "d", "up")).toBe("a")
    expect(nearest(boxes, "a", "left")).toBeUndefined()
    expect(nearest(boxes, "gone", "left")).toBeUndefined()
  })

  it("tells marks that lie over each other apart by their middle", () => {
    const over = new Map([[1, box(0, 0, 10, 20)], [2, box(0, 10, 10, 20)]])
    expect(nearest(over, 1, "down")).toBe(2)
    expect(nearest(over, 2, "up")).toBe(1)
  })

  it("reads the arrow keys only", () => {
    expect(directionOf("ArrowUp")).toBe("up")
    expect(directionOf("j")).toBeUndefined()
  })
})
