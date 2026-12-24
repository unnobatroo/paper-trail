import { describe, expect, it } from "vitest"

import { STOPS, pull } from "@/lib/pinboard"

describe("the string on the pinboard", () => {
  it("runs from the first pin to the last, and ends on each on its way", () => {
    STOPS.forEach(([x, y], i) => {
      const { path, end } = pull(i / (STOPS.length - 1))
      expect(end.x).toBeCloseTo(x)
      expect(end.y).toBeCloseTo(y)
      expect(path.split("Q")).toHaveLength(i + 1)
    })
  })

  it("hangs between two pins, and never goes past its ends", () => {
    const [[ax, ay], [bx, by]] = STOPS
    const { end } = pull(0.5 / (STOPS.length - 1))
    expect(end.x).toBeCloseTo((ax + bx) / 2)
    expect(end.y).toBeGreaterThan((ay + by) / 2)
    expect(pull(-1)).toEqual(pull(0))
    expect(pull(2)).toEqual(pull(1))
  })
})
