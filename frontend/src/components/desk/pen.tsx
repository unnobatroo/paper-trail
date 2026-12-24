import { useRef, useState, type CSSProperties, type RefObject } from "react"
import { motion, useReducedMotion } from "motion/react"

import { useInk } from "@/hooks/use-ink"
import { useLoaded } from "@/hooks/use-loaded"
import { PEN } from "@/lib/pen"
import { LAND } from "@/lib/motion"
import { cn } from "@/lib/utils"

const SPOT = { "--x": 6, "--y": 37, width: PEN.width, height: PEN.height } as CSSProperties

/** A pen that draws when it is picked up. A plaything: it has no name for a screen reader, and phones do without. */
export function Pen({ desk }: { desk: RefObject<HTMLElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const tip = useRef<HTMLElement>(null)
  const ink = useInk(canvas, PEN.strokeWidth)
  const [held, setHeld] = useState(false)
  const still = useReducedMotion()
  const [resting, setResting] = useState(false)
  const [loaded, picture] = useLoaded()

  const draw = () => {
    const at = tip.current?.getBoundingClientRect()
    const sheet = canvas.current?.getBoundingClientRect()
    if (at && sheet) ink.draw(at.x - sheet.x, at.y - sheet.y)
  }

  return (
    <>
      <canvas ref={canvas} aria-hidden="true" style={{ color: PEN.ink }} className="pointer-events-none absolute inset-0 size-full mix-blend-multiply dark:opacity-85 dark:mix-blend-normal" />
      <motion.div
        aria-hidden="true"
        className="on-desk z-4 cursor-grab touch-none drop-shadow-[0_10px_7px_#00000030] active:cursor-grabbing narrow:hidden"
        style={SPOT}
        drag={resting}
        dragConstraints={desk}
        dragElastic={0.05}
        dragMomentum={false}
        initial={still ? { opacity: 0 } : { opacity: 0, y: 160, rotate: 90 }}
        animate={{ opacity: 1, y: 0, rotate: held ? PEN.tilt.writing : PEN.tilt.lying }}
        onAnimationComplete={() => setResting(true)}
        transition={{ ...LAND, delay: held ? 0 : 0.5 }}
        onPointerDown={() => {
          setHeld(true)
          ink.startLine()
        }}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        onDrag={draw}
        onDragEnd={() => setHeld(false)}
      >
        <i ref={tip} className="absolute" style={{ left: PEN.tip.x, top: PEN.tip.y }} />
        <img {...picture} src={PEN.picture} alt="" draggable={false} className={cn("pointer-events-none block size-full transition-opacity duration-200", !loaded && "opacity-0")} />
      </motion.div>
    </>
  )
}
