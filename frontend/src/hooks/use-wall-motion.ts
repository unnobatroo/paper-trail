import { useEffect, useLayoutEffect, useRef, type RefObject } from "react"
import { useInView, useReducedMotionConfig } from "motion/react"

import { NARROW, type Plan } from "@/lib/wall/arrange"
import { IN_SIGHT, SETTLE } from "@/lib/motion"

const EASING = `cubic-bezier(${SETTLE})`
const DEAL = { duration: 1100, easing: EASING, fill: "backwards" } as const
const TRAVEL = { duration: 900, easing: EASING, fill: "backwards" } as const

/** The pages are dealt out once a visit, not every time someone comes back to the front page. */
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
 * arranged by something else only the marks travel. Back on their pages they come up in their
 * place: hundreds of them flying in from everywhere can't be followed. Returns whether the wall still waits to be dealt.
 */
export function useWallMotion(plan: Plan | undefined, { field, pages, marks }: Refs): boolean {
  const still = useReducedMotionConfig()
  const seen = useInView(field, IN_SIGHT)

  useEffect(() => {
    if (!plan || !seen || still || dealt) return
    dealt = true
    if ((field.current?.clientWidth ?? 0) < NARROW) {
      // hundreds of pages in flight are too much for a phone: there the wall comes up as one
      field.current?.animate([{ opacity: 0, transform: "translateY(40px)" }, {}], DEAL)
      return
    }
    const middle = (field.current?.clientWidth ?? 0) / 2
    const sheets = [...(pages.current?.children ?? [])] as HTMLElement[]
    sheets.forEach((sheet, i) => {
      const from = `translate(${(middle - sheet.offsetLeft) * 0.35}px, ${-sheet.offsetTop - 200}px) scale(1.3)`
      sheet.animate([{ opacity: 0, transform: from }, {}], { ...DEAL, delay: i * 5 })
    })
    const places = [...plan.places.values()]
    ;[...(marks.current?.children ?? [])].forEach((mark, i) => {
      mark.animate([{ opacity: 0 }, {}], { duration: 350, fill: "backwards", delay: 900 + places[i].target.y * 1.6 })
    })
  }, [plan, seen, still, field, pages, marks])

  const last = useRef(plan)
  useLayoutEffect(() => {
    const before = last.current
    last.current = plan
    if (!plan || !before || before.arrangement === plan.arrangement || still) return
    if (plan.arrangement === "pages") {
      // once the pages have come up
      for (const mark of marks.current?.children ?? []) mark.animate([{ opacity: 0 }, {}], { duration: 350, fill: "backwards", delay: 250 })
      return
    }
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
  }, [plan, still, field, marks])

  return !seen && !still && !dealt
}
