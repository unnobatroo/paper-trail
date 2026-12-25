/**
 * How things move here. One pace everywhere: slow enough to follow, starting at once and coming to
 * rest without a bounce. A piece takes one of these and has no times of its own.
 */

/** Without a bounce, and it can be turned around on its way. */
const spring = (visualDuration: number) => ({ type: "spring", visualDuration, bounce: 0 }) as const

/** Something comes to rest: on the desk, on a pile, in a list. */
export const LAND = spring(0.8)
/** A page of the strategy is laid down, large. */
export const LAY = spring(0.8)
/** The same thing goes to its place on the next page: the search, a topic. */
export const GLIDE = spring(0.6)
/** Something answers the hand: it is pointed at, picked up, let go. */
export const LIFT = spring(0.45)

/** Things that arrive together do so one after another: this much later each, in seconds. */
export const NEXT = 0.09

/**
 * When something that waits to be seen starts: once, as it comes over the window's lower edge.
 * Never a share of the thing itself, which one taller than the window can't show.
 */
export const IN_SIGHT = { once: true, margin: "0px 0px -8% 0px" } as const

/** Starts at once and settles softly, as `ease-settle` does in the stylesheet. */
export const SETTLE = [0.22, 0.7, 0.2, 1] as const
/** Speeds up as gently as it slows down. */
const ACROSS = [0.5, 0, 0.2, 1] as const
/** Comes into sight, or goes. */
export const FADE = { duration: 0.35, ease: "easeOut" } as const
/** A page goes back to where it was picked up. */
export const RETURN = { duration: 0.7, ease: SETTLE }
/** Ink runs along a word. */
export const INKED = { duration: 0.5, ease: SETTLE }
/** One page takes the place of another. */
export const SLIDE = { duration: 0.5, ease: SETTLE }
/** A page is taken off the pile. */
export const TOSS = { duration: 0.7, ease: ACROSS } as const
/** Something long is drawn, printed or counted before one's eyes. */
export const DRAW = { duration: 1.8, ease: ACROSS } as const

/** What scrolling moves trails it softly, so a wheel's steps don't show. */
export const FOLLOW = { stiffness: 110, damping: 20, mass: 0.8 } as const
/** The character's eyes, and a page that goes along with the pointer. */
export const TRAIL = { stiffness: 130, damping: 23 } as const
