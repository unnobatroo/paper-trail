import { overlap, type Box } from "@/lib/surface/box"

export type Direction = "left" | "right" | "up" | "down"

const DIRECTIONS = new Map<string, Direction>([["ArrowLeft", "left"], ["ArrowRight", "right"], ["ArrowUp", "up"], ["ArrowDown", "down"]])

/** The way an arrow key points; nothing for any other key. */
export const directionOf = (key: string): Direction | undefined => DIRECTIONS.get(key)

/** How much standing off to the side counts against a mark, compared with being further away. */
const ASIDE = 2
/** Edges this close count as touching. */
const TOLERANCE = 0.01

/** A box as seen when looking one way: how far along it starts and ends, and where it lies across. */
function facing(b: Box, towards: Direction) {
  const across = towards === "left" || towards === "right" ? { start: b.y, end: b.y + b.height } : { start: b.x, end: b.x + b.width }
  switch (towards) {
    case "right": return { near: b.x, far: b.x + b.width, across }
    case "left": return { near: -b.x - b.width, far: -b.x, across }
    case "down": return { near: b.y, far: b.y + b.height, across }
    case "up": return { near: -b.y - b.height, far: -b.y, across }
  }
}

type Found = { ahead: boolean; distance: number; aside: number }

function closer(a: Found, b: Found): boolean {
  if (a.ahead !== b.ahead) return a.ahead
  return a.distance < b.distance || (a.distance === b.distance && a.aside < b.aside)
}

/**
 * The mark an arrow key leads to: the closest one that way, and one straight ahead before one off
 * to the side. Quotes can lie over each other on a page; between those, the centre decides which
 * way the other is. Nothing when there is none.
 */
export function nearest<Id>(boxes: ReadonlyMap<Id, Box>, from: Id, towards: Direction): Id | undefined {
  const start = boxes.get(from)
  if (!start) return undefined
  const here = facing(start, towards)
  const middle = (f: typeof here) => (f.near + f.far) / 2
  const middleAcross = (f: typeof here) => (f.across.start + f.across.end) / 2

  let best: (Found & { id: Id }) | undefined
  for (const [id, box] of boxes) {
    if (id === from) continue
    const there = facing(box, towards)
    const beyond = there.near >= here.far - TOLERANCE
    if (!beyond && !(overlap(start, box) && middle(there) > middle(here) + TOLERANCE)) continue
    const gap = Math.max(0, there.near - here.far)
    const aside = Math.abs(middleAcross(there) - middleAcross(here))
    const ahead = there.across.start < here.across.end && here.across.start < there.across.end
    const found = { id, ahead, distance: ahead ? gap : gap + ASIDE * aside, aside }
    if (!best || closer(found, best)) best = found
  }
  return best?.id
}
