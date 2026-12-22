import { zoomIdentity } from "d3-zoom"
import { describe, expect, it } from "vitest"

import { overlap, type Box } from "@/lib/surface/box"
import { fitScale, frame, inView, pagesToSharpen } from "@/lib/surface/camera"
import { groupRows, layerOf, placeGroups, type Group } from "@/lib/surface/groups"
import { directionOf, nearest, type Direction } from "@/lib/surface/nearest"
import { pageGrid, quoteBox, quoteLines } from "@/lib/surface/pages"
import { row } from "@/test/fixtures"

const SHEET = { pages: 175, page_width: 108, page_height: 153 }
const inside = (b: Box, area: Box) =>
  b.x >= area.x - 1e-6 && b.y >= area.y - 1e-6 && b.x + b.width <= area.x + area.width + 1e-6 && b.y + b.height <= area.y + area.height + 1e-6

describe("pageGrid", () => {
  const grid = pageGrid(SHEET, 22)

  it("lays the pages out in rows, in the strategy's own proportions", () => {
    expect(grid.page(1)).toEqual({ x: 0, y: 0, width: 100, height: (100 * 153) / 108 })
    expect(grid.page(22).y).toBe(0)
    expect(grid.page(23)).toMatchObject({ x: 0, y: grid.page(1).height + 9 })
  })

  it("is just large enough for every page", () => {
    const all = Array.from({ length: 175 }, (_, i) => grid.page(i + 1))
    expect(all.every((p) => inside(p, { x: 0, y: 0, ...grid }))).toBe(true)
    expect(grid.page(22).x + 100).toBe(grid.width)
    expect(grid.page(175).y + grid.page(175).height).toBeCloseTo(grid.height)
  })

  it("puts a quote's lines and the box around them on their page", () => {
    const mark = { candidate_id: 1, page: 2, boxes: [{ x: 0.5, y: 0.1, w: 0.4, h: 0.02 }, { x: 0.1, y: 0.12, w: 0.3, h: 0.02 }] }
    expect(quoteLines(grid, mark)).toHaveLength(2)
    const box = quoteBox(grid, mark)
    expect(box.x).toBeCloseTo(109 + 10)
    expect(box.width).toBeCloseTo(80)
    expect(inside(box, grid.page(2))).toBe(true)
  })

  it("keeps a thin line large enough to point at", () => {
    expect(quoteBox(grid, { candidate_id: 1, page: 1, boxes: [{ x: 0, y: 0, w: 0.5, h: 0.001 }] }).height).toBe(1.3)
  })
})

describe("groupRows", () => {
  const rows = [
    row({ id: 1, verdict: "gap", topic: "green", deadline_year: 2050 }),
    row({ id: 2, verdict: "progress", topic: "green", deadline_year: 2030 }),
    row({ id: 3, verdict: "gap", topic: null, deadline_year: null }),
  ]
  const topics = [{ code: "water", label: "Water" }, { code: "green", label: "Trees and parks" }]
  const keys = (groups: Group[]) => groups.map((g) => [g.key, g.ids])

  it("goes by topic, the best result first, and leaves empty topics out", () => {
    expect(keys(groupRows(rows, "topics", topics))).toEqual([["green", [2, 1]], ["other", [3]]])
  })

  it("goes by the years there are, those without one last", () => {
    expect(groupRows(rows, "deadlines", topics)).toEqual([
      { key: "2030", label: "By 2030", ids: [2] },
      { key: "2050", label: "By 2050", ids: [1] },
      { key: "none", label: "No deadline", ids: [3] },
    ])
  })

  it("goes by result", () => {
    expect(keys(groupRows(rows, "results", topics))).toEqual([["progress", [2]], ["gap", [1, 3]]])
  })

  it("reads the layer from an address, whatever is typed there", () => {
    expect([layerOf("topics"), layerOf("nonsense"), layerOf(null)]).toEqual(["topics", "pages", "pages"])
  })
})

describe("placeGroups", () => {
  let next = 0
  const group = (key: string, count: number): Group => ({ key, label: key, ids: Array.from({ length: count }, () => next++) })
  const spacing = { heading: 60, gap: 30, leastCount: 15 }
  const area = { width: 2389, height: 1204 }

  it.each([
    ["the topics of a real strategy", [90, 59, 26, 19, 18, 15, 9, 8, 6]],
    ["one large group and three tiny ones", [238, 9, 2, 1]],
    ["a single group of one", [1]],
  ])("fits %s, with nothing over anything else", (_, counts) => {
    const groups = counts.map((n, i) => group(String(i), n))
    const placed = placeGroups(groups, area, spacing)
    expect(placed.tiles.size).toBe(counts.reduce((a, b) => a + b))
    expect(placed.groups).toHaveLength(counts.length)
    for (const { ids, box } of placed.groups) {
      expect(inside(box, { x: 0, y: 0, ...area })).toBe(true)
      const tiles = ids.map((id) => placed.tiles.get(id)!)
      expect(tiles.every((t) => t.width > 0 && t.height > 0 && inside(t, { ...box, y: box.y + 60, height: box.height - 60 }))).toBe(true)
      expect(tiles.some((t, i) => tiles.slice(i + 1).some((other) => overlap(t, other)))).toBe(false)
    }
    const boxes = placed.groups.map((g) => g.box)
    expect(boxes.some((b, i) => boxes.slice(i + 1).some((other) => overlap(b, other)))).toBe(false)
  })

  it("doesn't blow up the tile of a group of one", () => {
    const [large, tiny] = [group("large", 200), group("tiny", 1)]
    const { tiles } = placeGroups([large, tiny], area, spacing)
    const size = (id: number) => tiles.get(id)!.width * tiles.get(id)!.height
    expect(size(tiny.ids[0])).toBeLessThan(size(large.ids[0]) * 3)
  })

  it("has nothing to place without promises", () => {
    expect(placeGroups([], area, spacing)).toEqual({ groups: [], tiles: new Map() })
  })
})

describe("nearest", () => {
  const at = (x: number, y: number, width = 10, height = 10): Box => ({ x, y, width, height })

  it("goes to the closest one straight ahead before a closer one to the side", () => {
    const boxes = new Map([["from", at(0, 0)], ["ahead", at(60, 0)], ["aside", at(15, 30)]])
    expect(nearest(boxes, "from", "right")).toBe("ahead")
    expect(nearest(boxes, "from", "down")).toBe("aside")
  })

  it("goes nowhere when there is nothing that way", () => {
    const boxes = new Map([["from", at(0, 0)], ["right", at(20, 0)]])
    expect(nearest(boxes, "from", "left")).toBeUndefined()
    expect(nearest(boxes, "gone", "left")).toBeUndefined()
  })

  it("gets in and out of a quote that lies within another", () => {
    const boxes = new Map([["outer", at(0, 0, 80, 40)], ["inner", at(0, 25, 80, 10)]])
    expect(nearest(boxes, "outer", "down")).toBe("inner")
    expect(nearest(boxes, "inner", "up")).toBe("outer")
  })

  it("knows the arrow keys from the others", () => {
    expect(["ArrowUp", "ArrowRight", "Enter", "constructor"].map(directionOf)).toEqual(["up", "right", undefined, undefined])
  })

  it("reaches every tile of an arrangement by keys alone", () => {
    const groups = [40, 12, 3, 1].map((n, g) => ({ key: `${g}`, label: "", ids: Array.from({ length: n }, (_, i) => g * 100 + i) }))
    const { tiles } = placeGroups(groups, { width: 2000, height: 1000 }, { heading: 60, gap: 30, leastCount: 8 })
    const reached = new Set([0])
    for (const id of reached)
      for (const way of ["left", "right", "up", "down"] satisfies Direction[]) {
        const to = nearest(tiles, id, way)
        if (to !== undefined) reached.add(to)
      }
    expect(reached.size).toBe(tiles.size)
  })
})

describe("the camera's framing", () => {
  const stage = { width: 1440, height: 900 }
  const inset = { top: 78, right: 500, bottom: 76, left: 20 }
  const box = { x: 300, y: 200, width: 94, height: 88 }

  it("puts a box in the middle of what no panel covers", () => {
    const camera = frame(box, stage, inset)
    expect(camera.k).toBeCloseTo(fitScale(box, stage, inset))
    const [x, y] = camera.apply([347, 244])
    expect([x, y]).toEqual([expect.closeTo((20 + 940) / 2), expect.closeTo((78 + 824) / 2)])
    expect(inView(box, frame(box, stage, inset, 5), stage, inset)).toBe(true)
  })

  it("comes no closer than asked, and copes with a window that is covered whole", () => {
    expect(frame(box, stage, inset, 3).k).toBe(3)
    expect(frame(box, { width: 100, height: 100 }, inset).k).toBeGreaterThan(0)
  })

  it("says when a mark has left the clear part", () => {
    expect(inView(box, zoomIdentity, stage, inset)).toBe(true)
    expect(inView(box, zoomIdentity.translate(700, 0), stage, inset)).toBe(false)
  })

  it("asks for full pictures only of the pages on the stage, and only up close", () => {
    const grid = pageGrid(SHEET, 22)
    expect(pagesToSharpen(grid, frame({ x: 0, y: 0, ...grid }, stage, inset), stage)).toEqual([])
    const pages = pagesToSharpen(grid, frame(grid.page(35), stage, { top: 0, right: 0, bottom: 0, left: 0 }), stage)
    expect(pages).toContain(35)
    expect(pages.length).toBeLessThan(12)
  })
})
