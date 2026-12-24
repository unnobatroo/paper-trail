/** What lies on the front page's desk, and where. */

import cap from "@/assets/objects/cap.webp"
import glass from "@/assets/objects/glass.webp"
import mug from "@/assets/objects/mug.webp"
import plant from "@/assets/objects/plant.webp"
import tram from "@/assets/objects/tram.webp"
import type { CityPromise } from "@/lib/promises"

/** Measured from the desk's centre, in percent of its size, so the middle stays clear for the question. */
type Spot = { x: number; y: number }

/** A page lies straight: it is there to be read. */
export type SheetSpot = Spot & {
  /** In pixels. */
  width: number
  /** A clipping: only the sentence, cut from a page drawn this wide. */
  cutFrom?: number
  /** Held by a clip. */
  clipped?: boolean
  /** Where it lies on a phone, which has room for three. */
  phone?: Pick<Spot, "x" | "y"> & { width?: number }
}

export const SHEET_SPOTS: SheetSpot[] = [
  { x: -39, y: -20, width: 172, phone: { x: -34, y: 39 } },
  { x: -33.5, y: 27, width: 268, cutFrom: 520, phone: { x: 2, y: 43, width: 226 } },
  { x: 29, y: -27, width: 158, clipped: true, phone: { x: 37, y: 40 } },
  { x: 40.5, y: 6, width: 176 },
  { x: 25, y: 34, width: 262, cutFrom: 520 },
]

/** `roomy` ones lie so close to the question that a small desk has no room for them. */
export type NoteSpot = Spot & { tilt: number; topic: string; roomy?: boolean }

export const NOTE_SPOTS: NoteSpot[] = [
  { topic: "green", x: -24, y: -31, tilt: 4 },
  { topic: "energy", x: -43.5, y: 11.5, tilt: -6 },
  { topic: "move", x: 42, y: -31, tilt: 7 },
  { topic: "heat", x: 25.5, y: 8, tilt: -5, roomy: true },
  { topic: "waste", x: -12.5, y: 40, tilt: -3 },
  { topic: "homes", x: 14, y: -40, tilt: -4 },
  { topic: "water", x: 42.5, y: 39, tilt: 5 },
]

/** `width` is in pixels, `shape` the width and height of the picture itself. */
export type ObjectSpot = Spot & { tilt: number; picture: string; width: number; shape: [number, number] }

export const OBJECT_SPOTS: ObjectSpot[] = [
  { picture: plant, x: -15.5, y: -37, tilt: 8, width: 112, shape: [640, 639] },
  { picture: glass, x: -26.5, y: -2, tilt: -8, width: 104, shape: [470, 640] },
  { picture: mug, x: -46.5, y: 38, tilt: 14, width: 158, shape: [640, 566] },
  { picture: cap, x: -1.5, y: 41, tilt: 38, width: 58, shape: [259, 260] },
  { picture: tram, x: 44.5, y: 25, tilt: 6, width: 104, shape: [628, 640] },
]

const TITLE = { least: 10, most: 60, best: 30 }
const LINES = { least: 2, most: 6, best: 3 }

/** A title that reads as one: it starts with a letter, isn't mostly capitals, and doesn't break off. */
function cleanTitle(title: string): boolean {
  if (title.length < TITLE.least || title.length > TITLE.most) return false
  const capitals = title.match(/\p{Lu}/gu)?.length ?? 0
  return /^\p{L}/u.test(title) && !/[:;,(–-]$/.test(title) && capitals * 4 < title.length
}

const presentable = (p: CityPromise): boolean =>
  cleanTitle(p.title) && p.lines.length >= LINES.least && p.lines.length <= LINES.most

/** How far a promise is from the ideal one to show: a short title, and a sentence of a few lines. */
const awkwardness = (p: CityPromise): number =>
  Math.abs(p.title.length - TITLE.best) + 8 * Math.abs(p.lines.length - LINES.best)

/**
 * The promises that lie on the desk: ones with a clean title whose sentence can be marked, each
 * from another page and, as long as there are enough, about another topic. What the record says
 * about them plays no part, and the same data always gives the same desk.
 */
export function chooseForDesk(promises: CityPromise[], count: number): CityPromise[] {
  const ranked = promises.filter(presentable).sort((a, b) => awkwardness(a) - awkwardness(b) || a.id - b.id)
  const chosen: CityPromise[] = []
  const take = (fits: (p: CityPromise) => boolean) => {
    for (const p of ranked) {
      if (chosen.length === count) return
      if (!chosen.some((c) => c.page === p.page) && fits(p)) chosen.push(p)
    }
  }
  take((p) => !chosen.some((c) => c.topic === p.topic))
  take(() => true)
  return chosen
}
