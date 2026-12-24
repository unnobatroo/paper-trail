import { useRef, type ReactNode } from "react"
import { motion, useReducedMotionConfig, useTransform } from "motion/react"

import { useScrolled } from "@/hooks/use-scrolled"
import { FADE } from "@/lib/motion"

type Props = {
  /** Its turn among the things that arrive together. */
  order?: number
  /** How crooked it lies, in degrees. */
  tilt?: number
  className?: string
  children: ReactNode
}

/** Something that comes to rest on the desk as it is scrolled into the window, and lifts off again on the way back. */
export function Arrive({ order = 0, tilt = 0, className, children }: Props) {
  const place = useRef<HTMLDivElement>(null)
  const still = useReducedMotionConfig()
  const rested = useScrolled(place, "0 1.05", `0 ${0.7 - order * 0.04}`)
  const y = useTransform(rested, [0, 1], [48 + order * 18, 0])
  const rotate = useTransform(rested, [0, 1], [tilt * 2, tilt])
  const scale = useTransform(rested, [0, 1], [0.97, 1])
  return (
    <div ref={place} className={className}>
      {/* where nothing should move, it fades in */}
      <motion.div initial={still ? { opacity: 0 } : false} whileInView={{ opacity: 1 }} viewport={{ once: true, amount: 0.2 }} transition={FADE} style={{ y, rotate, scale, willChange: "transform" }} className="h-full">{children}</motion.div>
    </div>
  )
}
