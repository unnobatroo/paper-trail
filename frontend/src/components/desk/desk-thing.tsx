import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { motion, useReducedMotion } from "motion/react"

import { cn } from "@/lib/utils"

/** A pointer that can rest on something and pick it up: a mouse, not a finger. */
const FINE_POINTER = "(hover: hover) and (pointer: fine)"

const LAND = { type: "spring", stiffness: 260, damping: 24, mass: 0.9 } as const
const LIFT = { type: "spring", stiffness: 420, damping: 30 } as const
const LANDED_AFTER = 1000 // ms

/** Whether a thing has come to rest on the desk after it was thrown there. */
export function useLanded(): boolean {
  const [landed, setLanded] = useState(false)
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
  /** What the visitor points at: this, something else, or nothing. */
  over: "this" | "other" | null
  onOver: (over: boolean) => void
}

type Props = DeskProps & {
  spot: { x: number; y: number; tilt: number; phone?: { x: number; y: number } }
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
export function DeskThing({ desk, order, over, onOver, spot, landed, hidden, className, style, children }: Props) {
  const still = useReducedMotion()
  const canDrag = useMediaQuery(FINE_POINTER)
  const dragged = useRef(false)
  const lifted = over === "this"
  return (
    <motion.div
      aria-hidden={hidden}
      className={cn("on-desk", canDrag && "cursor-grab active:cursor-grabbing", className)}
      style={{ "--x": spot.x, "--y": spot.y, "--phone-x": spot.phone?.x, "--phone-y": spot.phone?.y, ...style } as CSSProperties}
      initial={still ? false : { opacity: 0, x: -spot.x * 8, y: 260, rotate: spot.tilt * 5, scale: 0.8 }}
      animate={{ opacity: over === "other" ? 0.16 : 1, x: 0, y: 0, rotate: lifted ? 0 : spot.tilt, scale: lifted ? 1.28 : 1, zIndex: lifted ? 5 : 1 }}
      transition={landed ? LIFT : { ...LAND, delay: 0.12 + order * 0.045 }}
      drag={canDrag}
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
