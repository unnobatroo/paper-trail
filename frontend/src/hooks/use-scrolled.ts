import type { RefObject } from "react"
import { useMotionValue, useReducedMotionConfig, useScroll, useSpring, type MotionValue } from "motion/react"

import { FOLLOW } from "@/lib/motion"

type Edge = `${number} ${number}`

/**
 * How far an element has come up the window, from 0 to 1, and back down again. An edge names a
 * point of the element and one of the window: "0 0.9" is its top at nine tenths of the window.
 * Where motion isn't wanted it is at `rest` for good.
 */
export function useScrolled(element: RefObject<HTMLElement | null>, from: Edge, to: Edge, rest = 1): MotionValue<number> {
  const still = useReducedMotionConfig()
  const { scrollYProgress } = useScroll({ target: element, offset: [from, to] })
  const trailing = useSpring(scrollYProgress, FOLLOW)
  const resting = useMotionValue(rest)
  return still ? resting : trailing
}
