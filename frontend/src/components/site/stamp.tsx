import type { CSSProperties, ReactNode } from "react"
import { motion } from "motion/react"

import rubber from "@/assets/objects/stamp.webp"
import { cn } from "@/lib/utils"

/** How long the rubber stamp takes, and when in that time the ink is on the paper. In seconds. */
export const STAMPING = { duration: 0.62, inked: 0.17 }

type StampProps = {
  /** The colour of the paper it is on; without one it is the green of evidence. */
  color?: string
  className?: string
  children: ReactNode
}

/** What a stamp leaves: words in a double frame. */
export function Stamp({ color, className, children }: StampProps) {
  return (
    <span
      style={{ "--stamp": color ?? "var(--jade-4)", "--frame": color ? "var(--ink)" : "var(--jade-11)" } as CSSProperties}
      className={cn(
        "light inline-flex items-center gap-2 rounded-[0.5625rem] border-3 border-(--frame) bg-(--stamp) px-4.5 py-3 text-[1.5625rem] leading-[1.02] font-[850] tracking-[-0.02em] font-stretch-[112%] shadow-[0_0_0_4px_var(--stamp),0_0_0_5px_var(--frame),0_12px_18px_-8px_#00000059]",
        color ? "text-ink" : "text-(--jade-12)",
        className,
      )}
    >
      {children}
    </span>
  )
}

/** The rubber stamp: comes down on the paper, presses, and lifts off again. */
export function RubberStamp({ delay = 0 }: { delay?: number }) {
  return (
    <motion.img
      src={rubber}
      alt=""
      className="pointer-events-none absolute -right-2.5 bottom-3.5 z-5 w-57.5 drop-shadow-[0_18px_14px_#0005]"
      initial={{ opacity: 0, x: 90, y: -150, scale: 1.35, rotate: 14 }}
      animate={{ opacity: [0, 1, 1, 1, 0], x: [90, 0, 0, 20, 110], y: [-150, 0, 0, -30, -190], scale: [1.35, 1, 0.97, 1.05, 1.35], rotate: [14, 0, 0, 2, 16] }}
      transition={{ duration: STAMPING.duration, times: [0, 0.28, 0.42, 0.55, 1], ease: "easeInOut", delay }}
    />
  )
}
