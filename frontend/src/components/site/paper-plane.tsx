import { useRef } from "react"
import { motion, useTransform } from "motion/react"

import plane from "@/assets/objects/paper-plane.webp"
import { useScrolled } from "@/hooks/use-scrolled"
import { cn } from "@/lib/utils"

type Point = { x: number; y: number }

/** Its way across, in percent of the strip: in from below, over the top of a loop, and out. */
const WAY: [Point, Point, Point, Point] = [{ x: -14, y: 96 }, { x: 34, y: 118 }, { x: 58, y: -36 }, { x: 114, y: 8 }]
const PATH = `M${WAY.map(({ x, y }) => `${x} ${y}`).join(" ").replace(/^(\S+ \S+) /, "$1C")}`
/** The picture itself flies up and to the right. */
const PICTURED = 24

const along = (axis: "x" | "y") => (t: number) => {
  const [a, b, c, d] = WAY.map((p) => p[axis])
  return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d
}
const x = along("x")
const y = along("y")

/** The character folded into a plane, crossing the page as one scrolls, and flying back on the way up. */
export function PaperPlane({ className }: { className?: string }) {
  const strip = useRef<HTMLDivElement>(null)
  const flown = useScrolled(strip, "0 1", "1 0.05", 0.55)
  const left = useTransform(flown, (t) => `${x(t)}%`)
  const top = useTransform(flown, (t) => `${y(t)}%`)
  const rotate = useTransform(flown, (t) => {
    const { offsetWidth: w = 1, offsetHeight: h = 1 } = strip.current ?? {}
    return PICTURED + (Math.atan2((y(t + 0.01) - y(t - 0.01)) * h, (x(t + 0.01) - x(t - 0.01)) * w) * 180) / Math.PI
  })
  return (
    <div ref={strip} aria-hidden="true" className={cn("pointer-events-none relative h-60 narrow:h-44", className)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className="absolute inset-0 size-full overflow-visible">
        <path d={PATH} stroke="var(--input)" strokeWidth={2} strokeDasharray="2 9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      {/* the carrier is as large as the strip: moving it by percent needs no layout */}
      <motion.div className="absolute inset-0" style={{ x: left, y: top }}>
        <motion.img src={plane} alt="" width={620} height={408} style={{ rotate }} className="absolute -top-14 -left-21 h-auto w-42 max-w-none drop-shadow-[0_18px_12px_#0003] narrow:-top-9 narrow:-left-14 narrow:w-28" />
      </motion.div>
    </div>
  )
}
