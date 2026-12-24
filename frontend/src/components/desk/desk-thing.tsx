import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { motion, useReducedMotion } from "motion/react"

import { LAND } from "@/lib/motion"
import { cn } from "@/lib/utils"

/** A pointer that can rest on something and pick it up: a mouse, not a finger. */
const FINE_POINTER = "(hover: hover) and (pointer: fine)"

const LIFT = { type: "spring", stiffness: 420, damping: 30 } as const
const LANDED_AFTER = 1000 // ms

/** Whether a thing has come to rest on the desk after it was thrown there. */
export function useLanded(settled: boolean): boolean {
  const [landed, setLanded] = useState(settled)
  useEffect(() => {
    const timer = setTimeout(() => setLanded(true), LANDED_AFTER)
    return () => clearTimeout(timer)
  }, [])
  return landed
}

export type DeskProps = {
  desk: RefObject<HTMLElement | null>
  /** Its turn to be thrown onto the desk. */
  order: number
  /** It lies there already: the visitor comes back to the desk as they left it. */
  settled: boolean
  /** What the visitor points at or types about: this, or neither. */
  over: "this" | "match" | null
  onOver: (over: boolean) => void
}

type Props = DeskProps & {
  spot: { x: number; y: number; tilt?: number; phone?: { x: number; y: number } }
  landed: boolean
  /** Only there to be looked at. */
  hidden?: boolean
  className?: string
  style?: CSSProperties
  children: ReactNode
}

/**
 * Something lying on the desk: it is thrown there, straightens up when pointed at, and can be
 * pushed around with a mouse. What it opens is a link inside it, so nothing depends on dragging.
 */
export function DeskThing({ desk, order, settled, over, onOver, spot, landed, hidden, className, style, children }: Props) {
  const still = useReducedMotion()
  const canDrag = useMediaQuery(FINE_POINTER)
  const dragged = useRef(false)
  // a drag measures the desk again when anything on it changes size, which would stop a thing on its way
  const [resting, setResting] = useState(settled)
  const lifted = over === "this"
  const tilt = spot.tilt ?? 0
  return (
    <motion.div
      aria-hidden={hidden}
      className={cn("on-desk", canDrag && "cursor-grab active:cursor-grabbing", className)}
      style={{ "--x": spot.x, "--y": spot.y, "--phone-x": spot.phone?.x, "--phone-y": spot.phone?.y, ...style } as CSSProperties}
      initial={settled ? false : still ? { opacity: 0 } : { opacity: 0, x: -spot.x * 8, y: 260, rotate: tilt * 5, scale: 0.8 }}
      animate={{ opacity: 1, x: 0, y: 0, rotate: lifted ? 0 : tilt, scale: lifted ? 1.28 : over === "match" ? 1.1 : 1, zIndex: lifted ? 5 : 1 }}
      onAnimationComplete={() => setResting(true)}
      transition={landed ? LIFT : { ...LAND, delay: 0.12 + order * 0.045 }}
      drag={canDrag && resting}
      dragConstraints={desk}
      dragElastic={0.12}
      dragTransition={{ power: 0.18, timeConstant: 180 }}
      whileDrag={{ scale: 1.1, zIndex: 6 }}
      onHoverStart={() => onOver(true)}
      onHoverEnd={() => onOver(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && onOver(true)}
      onBlur={() => onOver(false)}
      onDragStart={() => {
        dragged.current = true
      }}
      // the click that ends a drag comes right after it
      onDragEnd={() => setTimeout(() => {
        dragged.current = false
      })}
      onClickCapture={(e) => {
        if (!dragged.current) return
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      {children}
    </motion.div>
  )
}
