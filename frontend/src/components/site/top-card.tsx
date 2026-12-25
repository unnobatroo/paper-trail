import { motion, useIsPresent, type HTMLMotionProps } from "motion/react"

import { LAND, TOSS } from "@/lib/motion"
import { cn } from "@/lib/utils"

type Props = HTMLMotionProps<"div"> & {
  /** To which side it is thrown when the next one comes. */
  tossed?: "left" | "right"
}

/** The card on top of a pile, inside AnimatePresence. One on its way out can no longer be read out, reached or pressed. */
export function TopCard({ tossed = "left", className, ...props }: Props) {
  const present = useIsPresent()
  const side = tossed === "left" ? -1 : 1
  return (
    <motion.div
      inert={!present}
      // at rest motion leaves no transform on it, and without a position it would lie under the sheets of the pile
      className={cn("panel relative flex flex-col p-8 narrow:p-5.5", className)}
      animate={{ x: 0, y: 0, rotate: 0, scale: 1 }}
      exit={{ x: side * 440, y: -35, rotate: side * 5, opacity: 0, zIndex: 1, transition: TOSS }}
      transition={LAND}
      {...props}
    />
  )
}
