import { useEffect, useRef, useState } from "react"
import { useInView, useReducedMotionConfig } from "motion/react"
import { annotate } from "rough-notation"

import { IN_SIGHT } from "@/lib/motion"
import { cn } from "@/lib/utils"

/** Runs a marker over a word of a heading, by hand, once the heading is in sight and stands. */
export function Highlight({ children, delay = 400 }: { children: string; delay?: number }) {
  const word = useRef<HTMLSpanElement>(null)
  const still = useReducedMotionConfig()
  const seen = useInView(word, IN_SIGHT)
  const [marked, setMarked] = useState(false)
  useEffect(() => {
    if (!word.current || !seen) return
    const mark = annotate(word.current, { type: "highlight", color: "var(--mark)", animate: !still, animationDuration: 900, iterations: 2, padding: 0 })
    const timer = setTimeout(() => {
      mark.show()
      setMarked(true)
    }, still ? 0 : delay)
    return () => {
      clearTimeout(timer)
      mark.remove()
    }
  }, [delay, still, seen])
  return (
    // the mark is drawn beside the word, under it; paper has other widths than the window it was drawn for
    <em className="relative isolate inline-block not-italic [&>svg]:-z-1 print:[&>svg]:hidden">
      <span ref={word} className={cn("inline-block px-[0.08em] leading-[0.98] transition-colors delay-250 duration-350", marked && "text-ink")}>{children}</span>
    </em>
  )
}
