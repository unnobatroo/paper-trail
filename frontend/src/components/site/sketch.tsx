import { useMemo } from "react"
import { motion, useMotionValue, useTransform, type MotionValue } from "motion/react"
import rough from "roughjs"
import type { Drawable, Options } from "roughjs/bin/core"
import type { RoughGenerator } from "roughjs/bin/generator"

import { cn } from "@/lib/utils"

const pencil = rough.generator()

type Props = {
  width: number
  height: number
  draw: (pencil: RoughGenerator, style: Options) => Drawable[]
  /** The same number always gives the same drawing. */
  seed?: number
  strokeWidth?: number
  /** How much of it is drawn, from 0 to 1, for a drawing that follows something. */
  drawn?: MotionValue<number>
  /** Fill the element it stands in, whatever its shape. */
  stretch?: boolean
  className?: string
}

/** Lines drawn by hand (Rough.js). */
export function Sketch({ width, height, draw, seed = 7, strokeWidth = 2, drawn, stretch = false, className }: Props) {
  // the drawing depends on its size and seed only
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const lines = useMemo(() => draw(pencil, { seed, roughness: 1.3, bowing: 1.4, stroke: "currentColor" }).flatMap((d) => pencil.toPaths(d)), [width, height, seed])
  // uncovered from its left end, as a pen gets on with it
  const whole = useMotionValue(1)
  const clipPath = useTransform(drawn ?? whole, (d) => (d >= 1 ? "none" : `inset(-10% ${100 - 110 * d}% -10% -10%)`))
  return (
    <motion.svg style={{ clipPath }} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio={stretch ? "none" : undefined} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" aria-hidden="true" className={cn("overflow-visible", className)}>
      {lines.map(({ d }, i) => (
        <path key={i} d={d} vectorEffect={stretch ? "non-scaling-stroke" : undefined} />
      ))}
    </motion.svg>
  )
}
