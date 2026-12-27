import { useRef, useState, type CSSProperties, type RefObject } from "react"
import { motion, useReducedMotionConfig } from "motion/react"

import { useInk } from "@/hooks/use-ink"
import { useLoaded } from "@/hooks/use-loaded"
import { PEN } from "@/lib/pen"
import { LAND, LIFT } from "@/lib/motion"
import { cn } from "@/lib/utils"

const SPOT = { "--x": 6, "--y": 37, "--phone-x": 36, "--phone-y": 1318, width: PEN.width, height: PEN.height } as CSSProperties

/** A pen that draws when it is picked up. A plaything: it has no name for a screen reader, and on a phone it only lies there. */
export function Pen({ desk }: { desk: RefObject<HTMLElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const tip = useRef<HTMLElement>(null)
  const ink = useInk(canvas, PEN.strokeWidth)
  const [held, setHeld] = useState(false)
  const still = useReducedMotionConfig()
  const [resting, setResting] = useState(false)
  const [loaded, picture] = useLoaded()

  const draw = () => {
    const at = tip.current?.getBoundingClientRect()
    const sheet = canvas.current?.getBoundingClientRect()
    if (at && sheet) ink.draw(at.x - sheet.x, at.y - sheet.y)
  }

  return (
    <>
      <canvas ref={canvas} aria-hidden="true" style={{ color: PEN.ink }} className="pointer-events-none absolute inset-0 size-full mix-blend-multiply narrow:hidden dark:opacity-85 dark:mix-blend-normal" />
      <motion.div
        aria-hidden="true"
        className="on-desk z-4 cursor-grab touch-none drop-shadow-low active:cursor-grabbing narrow:pointer-events-none"
        style={SPOT}
        drag={resting}
        dragConstraints={desk}
        dragElastic={0.05}
        dragMomentum={false}
        initial={still ? { opacity: 0 } : { opacity: 0, y: 90, rotate: 10 }}
        animate={{ opacity: 1, y: 0, rotate: held ? PEN.tilt.writing : PEN.tilt.lying }}
        onAnimationComplete={() => setResting(true)}
        transition={resting ? LIFT : { ...LAND, delay: 0.9 }}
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
        {/* on a phone a millimetre is smaller */}
        <img {...picture} src={PEN.picture} alt="" width={PEN.width} height={PEN.height} draggable={false} className={cn("pointer-events-none block size-full narrow:scale-77 transition-opacity duration-350", !loaded && "opacity-0")} />
      </motion.div>
    </>
  )
}
