/** Where the camera has to stand to show something. A transform is d3-zoom's: a shift and a scale. */

import { zoomIdentity, type ZoomTransform } from "d3-zoom"

import type { Box } from "@/lib/surface/box"
import type { PageGrid } from "@/lib/surface/pages"

export type Size = { width: number; height: number }

/** The edges of the stage that something else covers: the top bar, an open panel. In pixels. */
export type Inset = { top: number; right: number; bottom: number; left: number }

/** The part of the stage nothing covers. */
const clear = (stage: Size, inset: Inset): Box => ({
  x: inset.left,
  y: inset.top,
  // a tiny window can be covered whole: the camera still needs somewhere to point
  width: Math.max(1, stage.width - inset.left - inset.right),
  height: Math.max(1, stage.height - inset.top - inset.bottom),
})

/** The scale at which a box just fits. */
export function fitScale(target: Size, stage: Size, inset: Inset): number {
  const view = clear(stage, inset)
  return Math.min(view.width / target.width, view.height / target.height)
}

/** The box as large as it fits, in the middle of what is clear, but never closer than `closest`. */
export function frame(target: Box, stage: Size, inset: Inset, closest = Infinity): ZoomTransform {
  const view = clear(stage, inset)
  const scale = Math.min(fitScale(target, stage, inset), closest)
  return zoomIdentity
    .translate(view.x + view.width / 2, view.y + view.height / 2)
    .scale(scale)
    .translate(-(target.x + target.width / 2), -(target.y + target.height / 2))
}

/** Whether all of a box is on the clear part of the stage. */
export function inView(box: Box, camera: ZoomTransform, stage: Size, inset: Inset): boolean {
  const view = clear(stage, inset)
  const [left, top] = camera.apply([box.x, box.y])
  const [right, bottom] = camera.apply([box.x + box.width, box.y + box.height])
  return left >= view.x && top >= view.y && right <= view.x + view.width && bottom <= view.y + view.height
}

/**
 * The pages worth a full picture: on the stage, and at least `readable` pixels wide there. From
 * further away the small ones say as much.
 */
export function pagesToSharpen(grid: PageGrid, camera: ZoomTransform, stage: Size, readable = 260): number[] {
  if (grid.page(1).width * camera.k < readable) return []
  const [left, top] = camera.invert([0, 0])
  const [right, bottom] = camera.invert([stage.width, stage.height])
  return Array.from({ length: grid.pages }, (_, i) => i + 1).filter((n) => {
    const p = grid.page(n)
    return p.x < right && p.x + p.width > left && p.y < bottom && p.y + p.height > top
  })
}
