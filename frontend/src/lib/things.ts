/** The things that lie around on the desk, with their size in the real world, so that they fit each other on every page. */

import cap from "@/assets/objects/cap.webp"
import cassette from "@/assets/objects/cassette.webp"
import clip from "@/assets/objects/clip.webp"
import glass from "@/assets/objects/glass.webp"
import mug from "@/assets/objects/mug.webp"
import paperclip from "@/assets/objects/paperclip.webp"
import pencil from "@/assets/objects/pencil.webp"
import plant from "@/assets/objects/plant.webp"
import setsquare from "@/assets/objects/setsquare.webp"
import tram from "@/assets/objects/tram.webp"

/** `mm` is how wide the whole picture would be on a real desk: most things lie at an angle in theirs. */
export const THINGS = {
  /** 45 mm long. */
  cap: { picture: cap, mm: 40, width: 174, height: 175 },
  cassette: { picture: cassette, mm: 100, width: 630, height: 409 },
  /** The common medium kind, 32 mm wide. */
  clip: { picture: clip, mm: 32, width: 168, height: 195 },
  /** A lens of 77 mm. */
  glass: { picture: glass, mm: 107, width: 360, height: 491 },
  /** 82 mm across, and the handle. */
  mug: { picture: mug, mm: 95, width: 372, height: 329 },
  /** The common kind, 33 mm long and 8 to 9 mm wide, in a picture with room for its shadow. */
  paperclip: { picture: paperclip, mm: 12.2, width: 171, height: 480 },
  /** Used for a while: 160 mm long. */
  pencil: { picture: pencil, mm: 113, width: 441, height: 443 },
  /** A pot of 130 mm. */
  plant: { picture: plant, mm: 130, width: 336, height: 336 },
  setsquare: { picture: setsquare, mm: 150, width: 585, height: 524 },
  /** A toy of 130 mm. */
  tram: { picture: tram, mm: 92, width: 312, height: 318 },
} as const

export type ThingName = keyof typeof THINGS
