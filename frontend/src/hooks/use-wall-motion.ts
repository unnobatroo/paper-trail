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
 * How the wall moves: the pages are dealt out onto it when it is first seen, and when it is
 * arranged another way everything travels from where it was. Back among the pages, a page comes
 * from the slip of its first promise, with its marks on it. Returns whether the wall still waits
 * to be dealt.
 */
export function useWallMotion(plan: Plan | undefined, { field, pages, marks }: Refs): boolean {
  const still = useReducedMotionConfig()
  const seen = useInView(field, IN_SIGHT)

  useEffect(() => {
    if (!plan || !seen || still || dealt) return
    dealt = true
    const width = field.current?.clientWidth ?? 0
    if (width < NARROW) {
      // hundreds of pages in flight are too much for a phone: there the wall comes up as one
      field.current?.animate([{ opacity: 0, transform: "translateY(40px)" }, {}], DEAL)
      return
    }
    const sheets = [...(pages.current?.children ?? [])] as HTMLElement[]
    // read before the first one moves, or each would have the browser lay out the page again
    const places = sheets.map((sheet) => ({ x: sheet.offsetLeft, y: sheet.offsetTop }))
    sheets.forEach((sheet, i) => {
      const from = `translate(${(width / 2 - places[i].x) * 0.35}px, ${-places[i].y - 200}px) scale(1.3)`
      sheet.animate([{ opacity: 0, transform: from }, {}], { ...DEAL, delay: i * 5 })
    })
  }, [plan, seen, still, field, pages])

  const last = useRef(plan)
  useLayoutEffect(() => {
    const before = last.current
    last.current = plan
    if (!plan || !before || before.arrangement === plan.arrangement || still) return
    const sheets = [...(pages.current?.children ?? [])] as HTMLElement[]
    const slips = [...(marks.current?.children ?? [])]
    // whoever changes their mind halfway sees only what they picked last
    for (const thing of [...sheets, ...slips]) thing.getAnimations().forEach((a) => a.cancel())
    const width = field.current?.clientWidth || 1
    const toPages = plan.arrangement === "pages"
    ;[...plan.places].forEach(([id, { mark: to }], i) => {
      const from = before.places.get(id)?.mark
      if (!from) return
      slips[i]?.animate(
        [
          { opacity: 1, transform: `translate(${from.x}px,${from.y}px) scale(${from.width / to.width},${from.height / to.height})` },
          // its sentence is marked on the page already
          { opacity: toPages ? 0 : 1, transform: `translate(${to.x}px,${to.y}px)` },
        ],
        { ...TRAVEL, delay: (to.x / width) * 180 },
      )
    })
    if (!toPages || !plan.page || width < NARROW) return
    sheets.forEach((sheet, i) => {
      const from = before.places.get(Number(sheet.querySelector<HTMLElement>("[data-mark]")?.dataset.mark))?.mark
      if (!from) return
      const to = plan.page!(i + 1)
      const start = `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.width / to.width},${from.height / to.height})`
      sheet.animate([{ transformOrigin: "0 0", transform: start }, { transformOrigin: "0 0", transform: "none" }], { ...TRAVEL, delay: (to.x / width) * 180 })
    })
  }, [plan, still, field, pages, marks])

  return !seen && !still && !dealt
}
