import { useRef, type ReactNode } from "react"
import { motion, useTransform } from "motion/react"

import { useScrolled } from "@/hooks/use-scrolled"

type Props = {
  /** How far it moves against the page while it crosses the window, in pixels. */
  by: number
  className?: string
  children: ReactNode
}

/** Something that lies nearer or farther than the page: scrolling moves it a little less or more. */
export function Depth({ by, className, children }: Props) {
  const place = useRef<HTMLDivElement>(null)
  const passed = useScrolled(place, "0 1", "1 0", 0.5)
  const y = useTransform(passed, [0, 1], [by, -by])
  return <div ref={place} className={className}><motion.div style={{ y, willChange: "transform" }}>{children}</motion.div></div>
}
