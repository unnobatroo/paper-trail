import { useRef, useState, type CSSProperties, type RefObject } from "react"
import { motion, useReducedMotion } from "motion/react"

import { useInk } from "@/hooks/use-ink"
import { PEN } from "@/lib/pen"

const SPOT = { "--x": 6, "--y": 37, width: PEN.width, height: PEN.height } as CSSProperties

/** A pen that draws when it is picked up. A plaything: it has no name for a screen reader, and phones do without. */
export function Pen({ desk }: { desk: RefObject<HTMLElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const tip = useRef<HTMLElement>(null)
  const ink = useInk(canvas, PEN.strokeWidth)
  const [held, setHeld] = useState(false)
  const still = useReducedMotion()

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
        drag
        dragConstraints={desk}
        dragElastic={0.05}
        dragMomentum={false}
        initial={still ? false : { opacity: 0, y: 160, rotate: 90 }}
        animate={{ opacity: 1, y: 0, rotate: held ? PEN.tilt.writing : PEN.tilt.lying }}
        transition={{ type: "spring", stiffness: 260, damping: 24, mass: 0.9, delay: held ? 0 : 0.5 }}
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
        <img src={PEN.picture} alt="" draggable={false} className="pointer-events-none block size-full" />
      </motion.div>
    </>
  )
}
