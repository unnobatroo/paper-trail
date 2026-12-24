/** The things that lie around on the desk, with their size in the real world, so that they fit each other on every page. */

import cap from "@/assets/objects/cap.webp"
import clip from "@/assets/objects/clip.webp"
import glass from "@/assets/objects/glass.webp"
import mug from "@/assets/objects/mug.webp"
import plant from "@/assets/objects/plant.webp"
import tram from "@/assets/objects/tram.webp"

/** `mm` is how wide the whole picture would be on a real desk: most things lie at an angle in theirs. */
export const THINGS = {
  /** 45 mm long. */
  cap: { picture: cap, mm: 40, width: 174, height: 175 },
  /** The common large kind, 41 mm wide. */
  clip: { picture: clip, mm: 42, width: 168, height: 195 },
  /** A lens of 77 mm. */
  glass: { picture: glass, mm: 107, width: 360, height: 491 },
  /** 82 mm across, and the handle. */
  mug: { picture: mug, mm: 95, width: 372, height: 329 },
  /** A pot of 130 mm. */
  plant: { picture: plant, mm: 130, width: 336, height: 336 },
  /** A toy of 130 mm. */
  tram: { picture: tram, mm: 92, width: 312, height: 318 },
} as const

export type ThingName = keyof typeof THINGS
