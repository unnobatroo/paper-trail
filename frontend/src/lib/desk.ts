/** What lies on the front page's desk, and where. */

import type { CityPromise } from "@/lib/promises"
import type { ThingName } from "@/lib/things"

/** Measured from the desk's centre, in percent of its size, so the middle stays clear for the question. */
type Spot = {
  x: number
  y: number
  /** On a phone the desk is longer than the window, and things lie above and below the question: `y` is in pixels from the top. */
  phone: { x: number; y: number }
}

/** A page lies straight: it is there to be read. */
export type SheetSpot = Spot & {
  /** In pixels. */
  width: number
  /** A clipping: only the sentence, cut from a page drawn this wide. */
  cutFrom?: number
  /** Held by a clip. */
  clipped?: boolean
  /** On a phone. */
  phone: Spot["phone"] & { width: number }
}

/** 148 mm, at the scale of the other things. */
const A5 = 192

export const SHEET_SPOTS: SheetSpot[] = [
  { x: -39, y: -20, width: A5, phone: { x: -26, y: 765, width: 146 } },
  { x: -35.75, y: 29, width: 268, cutFrom: 520, phone: { x: 13, y: 950, width: 226 } },
  { x: 29, y: -25, width: A5, clipped: true, phone: { x: 24, y: 785, width: 146 } },
  { x: 40.5, y: 7, width: A5, phone: { x: -26, y: 1226, width: 146 } },
  { x: 25, y: 34, width: 262, cutFrom: 520, phone: { x: -10, y: 1432, width: 226 } },
]

/** `roomy` ones lie so close to the question that a small desk has no room for them; a phone's long one has. */
type LooseSpot = Spot & { tilt: number; roomy?: boolean }

export type NoteSpot = LooseSpot & { topic: string }

export const NOTE_SPOTS: NoteSpot[] = [
  { topic: "green", x: -26, y: -31, tilt: 4, phone: { x: -32, y: 600 } },
  { topic: "energy", x: -43.5, y: 11.5, tilt: -6, phone: { x: -32, y: 1066 } },
  { topic: "move", x: 42, y: -31, tilt: 7, phone: { x: 0, y: 612 } },
  { topic: "heat", x: 25.5, y: 8, tilt: -5, roomy: true, phone: { x: 0, y: 1078 } },
  { topic: "waste", x: -12.5, y: 40, tilt: -3, phone: { x: 32, y: 1064 } },
  { topic: "homes", x: 14, y: -35.5, tilt: -4, phone: { x: 32, y: 598 } },
  { topic: "water", x: 42.5, y: 39, tilt: 5, phone: { x: 11, y: 1188 } },
]

export type ObjectSpot = LooseSpot & { name: ThingName }

export const OBJECT_SPOTS: ObjectSpot[] = [
  { name: "plant", x: -14.5, y: -36, tilt: 8, phone: { x: -37, y: 150 } },
  { name: "glass", x: -28.5, y: 0, tilt: -8, phone: { x: 36, y: 152 } },
  { name: "mug", x: -47, y: 41, tilt: 14, phone: { x: -36, y: 948 } },
  { name: "cap", x: -1.5, y: 41, tilt: 38, phone: { x: 17, y: 1306 } },
  { name: "tram", x: 30.2, y: 20.5, tilt: 6, roomy: true, phone: { x: 36, y: 1200 } },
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
