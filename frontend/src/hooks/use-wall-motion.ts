import { useEffect, useLayoutEffect, useRef, type RefObject } from "react"
import { useInView, useReducedMotion } from "motion/react"

import type { Plan } from "@/lib/wall/arrange"

const DEAL = { duration: 620, easing: "cubic-bezier(.2,.85,.25,1)", fill: "backwards" } as const
const TRAVEL = { duration: 560, easing: "cubic-bezier(.3,.9,.2,1)", fill: "backwards" } as const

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
 * arranged another way only the marks travel. Returns whether the wall still waits to be dealt.
 */
export function useWallMotion(plan: Plan | undefined, { field, pages, marks }: Refs): boolean {
  const still = useReducedMotion()
  const seen = useInView(field, { once: true, amount: 0.25 })

  useEffect(() => {
    if (!plan || !seen || still || dealt) return
    dealt = true
    const middle = (field.current?.clientWidth ?? 0) / 2
    const sheets = [...(pages.current?.children ?? [])] as HTMLElement[]
    sheets.forEach((sheet, i) => {
      const from = `translate(${(middle - sheet.offsetLeft) * 0.7}px, ${-sheet.offsetTop - 420}px) rotate(${(i % 7) * 9 - 27}deg) scale(1.9)`
      sheet.animate([{ opacity: 0, transform: from }, {}], { ...DEAL, delay: i * 5 })
    })
    const places = [...plan.places.values()]
    ;[...(marks.current?.children ?? [])].forEach((mark, i) => {
      mark.animate([{ opacity: 0 }, {}], { duration: 140, fill: "backwards", delay: 560 + places[i].target.y * 1.6 })
    })
  }, [plan, seen, still, field, pages, marks])

  const last = useRef(plan)
  useLayoutEffect(() => {
    const before = last.current
    last.current = plan
    if (!plan || !before || before.arrangement === plan.arrangement || still) return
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
