/** How things move here: the springs and times that more than one piece shares. */

/** Something thrown onto the desk comes to rest. */
export const LAND = { type: "spring", stiffness: 260, damping: 24, mass: 0.9 } as const
/** A page of the strategy is laid down, large. */
export const LAY = { type: "spring", stiffness: 240, damping: 29 } as const
/** The same thing goes to its place on the next page: the search, a topic. */
export const GLIDE = { type: "spring", stiffness: 420, damping: 38 } as const

/** Starts at once and settles softly, as `ease-settle` does in the stylesheet. */
const SETTLE = [0.2, 0.8, 0.2, 1] as const
/** A page goes back to where it was picked up. */
export const RETURN = { duration: 0.4, ease: SETTLE }
/** Ink runs along a word. */
export const INKED = { duration: 0.22, ease: SETTLE }
/** A page is thrown off the pile, and, the other way round, brought back onto it. */
export const TOSS = { duration: 0.38, ease: [0.55, 0, 0.85, 0.4] } as const
export const BRING = { duration: 0.38, ease: [0.15, 0.6, 0.45, 1] } as const
