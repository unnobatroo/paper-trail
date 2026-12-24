import { useState } from "react"
import { motion, useReducedMotion } from "motion/react"

import { Paper } from "@/components/paper/paper"
import type { Flight } from "@/hooks/use-way-back"
import { RETURN } from "@/lib/motion"

/** From the page's place on the promise to the one it lies in now. */
function wayHome({ from, home }: Flight) {
  const to = home.getBoundingClientRect()
  return {
    x: to.x + to.width / 2 - (from.x + from.width / 2),
    y: to.y + to.height / 2 - (from.y + from.height / 2),
    scale: to.width / from.width,
  }
}

/** The page of the promise one leaves, shrinking back to where it lies. Its place shows it already, so it only fades over it. */
export function ReturningPage({ flight, onLanded }: { flight: Flight; onLanded: () => void }) {
  const still = useReducedMotion()
  const [way] = useState(() => wayHome(flight))
  if (still) return null
  const { x, y, width, height } = flight.from
  return (
    <motion.div
      aria-hidden="true"
      className="light pointer-events-none fixed z-30 paper"
      style={{ left: x, top: y, width, height }}
      animate={{ ...way, opacity: [1, 1, 0] }}
      transition={{ ...RETURN, opacity: { duration: RETURN.duration, times: [0, 0.75, 1] } }}
      onAnimationComplete={onLanded}
    >
      <Paper promise={flight.promise} large />
    </motion.div>
  )
}
