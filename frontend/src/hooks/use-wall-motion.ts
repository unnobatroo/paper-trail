import { useEffect, useLayoutEffect, useRef, type RefObject } from "react"
import { useInView, useReducedMotionConfig } from "motion/react"

import { NARROW, type Plan } from "@/lib/wall/arrange"
import { IN_SIGHT, SETTLE } from "@/lib/motion"

const EASING = `cubic-bezier(${SETTLE})`
const DEAL = { duration: 1100, easing: EASING, fill: "backwards" } as const
const TRAVEL = { duration: 900, easing: EASING, fill: "backwards" } as const

/** Coming back to the front page deals them no second time. */
let dealt = false

type Refs = {
  field: RefObject<HTMLElement | null>
  /** Its children are the pages, in order. */
  pages: RefObject<HTMLElement | null>
  /** Its children are the marks, in the order of `plan.places`. */
  marks: RefObject<HTMLElement | null>
}

/**
 * How the wall moves: the pages are dealt out onto it when it is first seen, and each time they
 * take the place of the slips. A promise's slip travels from its page to its group, and on to the
 * next. Returns whether the wall still waits to be dealt.
 */
export function useWallMotion(plan: Plan | undefined, { field, pages, marks }: Refs): boolean {
  const still = useReducedMotionConfig()
  const seen = useInView(field, IN_SIGHT)

  useEffect(() => {
    if (!plan || !seen || still || dealt) return
    dealt = true
    deal(field.current, pages.current)
  }, [plan, seen, still, field, pages])

  const last = useRef(plan)
  useLayoutEffect(() => {
    const before = last.current
    last.current = plan
    if (!plan || !before || before.arrangement === plan.arrangement || still) return
    // whoever changes their mind halfway sees only what they picked last
    for (const thing of [...(pages.current?.children ?? []), ...(marks.current?.children ?? [])]) thing.getAnimations().forEach((a) => a.cancel())
    if (plan.arrangement === "pages") return deal(field.current, pages.current)
    const width = field.current?.clientWidth || 1
    ;[...plan.places].forEach(([id, { mark: to }], i) => {
      const from = before.places.get(id)?.mark
      if (!from) return
      marks.current?.children[i].animate(
        [
          { transform: `translate(${from.x}px,${from.y}px) scale(${from.width / to.width},${from.height / to.height})` },
          { transform: `translate(${to.x}px,${to.y}px)` },
        ],
        { ...TRAVEL, delay: (to.x / width) * 180 },
      )
    })
  }, [plan, still, field, pages, marks])

  return !seen && !still && !dealt
}

function deal(field: HTMLElement | null, pages: HTMLElement | null) {
  const width = field?.clientWidth ?? 0
  if (width < NARROW) {
    // hundreds of pages in flight are too much for a phone: there the wall comes up as one
    field?.animate([{ opacity: 0, transform: "translateY(40px)" }, {}], DEAL)
    return
  }
  const sheets = [...(pages?.children ?? [])] as HTMLElement[]
  // read before the first one moves, or each would have the browser lay out the page again
  const places = sheets.map((sheet) => ({ x: sheet.offsetLeft, y: sheet.offsetTop }))
  sheets.forEach((sheet, i) => {
    const from = `translate(${(width / 2 - places[i].x) * 0.35}px, ${-places[i].y - 200}px) scale(1.3)`
    sheet.animate([{ opacity: 0, transform: from }, {}], { ...DEAL, delay: i * 5 })
  })
}
