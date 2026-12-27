import { motion } from "motion/react"

import { GLIDE } from "@/lib/motion"
import { cn } from "@/lib/utils"

/** The pill behind the chosen one of a few, which slides over from the last one. `of` names the group it moves in. Each one is `relative`, and only what holds them all `isolate`: it passes below every word. */
export const Marker = ({ of, at, className }: { of: string; at?: string; className?: string }) => (
  <motion.i layoutId={of} layoutDependency={at} transition={GLIDE} aria-hidden="true" className={cn("absolute inset-0 -z-1 rounded-pill chosen", className)} />
)
