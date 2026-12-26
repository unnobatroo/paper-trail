import type { CSSProperties, ReactNode } from "react"
import { motion } from "motion/react"

import rubber from "@/assets/objects/stamp.webp"
import { cn } from "@/lib/utils"

/** How long the rubber stamp takes, and when in that time the ink is on the paper. In seconds. */
export const STAMPING = { duration: 0.75, inked: 0.21 }

type StampProps = {
  /** The colour of the paper it is on; without one it is the green of evidence. */
  color?: string
  /** The whole promise is done: a full green, dark on a light page and bright on a dark one. */
  done?: boolean
  /** For beside words of the usual size, in a list or a line. */
  small?: boolean
  className?: string
  children: ReactNode
}

/** What a stamp leaves: words in a double frame. */
export function Stamp({ color, done, small, className, children }: StampProps) {
  return (
    <span
      style={done ? undefined : { "--stamp": color ?? "var(--jade-4)", "--frame": color ? "var(--ink)" : "var(--jade-11)" } as CSSProperties}
      className={cn(
        "light inline-flex items-center rounded-md border-(--frame) bg-(--stamp) leading-[1.02] font-[850] tracking-[-0.02em] font-stretch-[112%]",
        small
          ? "gap-1.5 border-2 px-2 py-1 text-sm shadow-[0_0_0_2px_var(--stamp),0_0_0_3px_var(--frame)]"
          : "gap-2 border-3 px-4.5 py-3 text-[1.5625rem] shadow-[0_0_0_4px_var(--stamp),0_0_0_5px_var(--frame),0_12px_18px_-8px_#00000059]",
        done ? "stamp-done" : color ? "text-ink" : "text-(--jade-12)",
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
      className="pointer-events-none absolute -right-2.5 bottom-3.5 z-5 w-57.5 drop-shadow-lying"
      initial={{ opacity: 0, x: 90, y: -150, scale: 1.35, rotate: 14 }}
      animate={{ opacity: [0, 1, 1, 1, 0], x: [90, 0, 0, 20, 110], y: [-150, 0, 0, -30, -190], scale: [1.35, 1, 0.97, 1.05, 1.35], rotate: [14, 0, 0, 2, 16] }}
      transition={{ duration: STAMPING.duration, times: [0, 0.28, 0.42, 0.55, 1], ease: "easeInOut", delay }}
    />
  )
}
