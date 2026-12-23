import { useEffect, useRef, useState } from "react"
import { useInView, useReducedMotion } from "motion/react"
import { annotate } from "rough-notation"

import { cn } from "@/lib/utils"

/** Runs a marker over a word of a heading, by hand, once the heading is in sight and stands. */
export function Highlight({ children, delay = 250 }: { children: string; delay?: number }) {
  const word = useRef<HTMLSpanElement>(null)
  const still = useReducedMotion()
  const seen = useInView(word, { once: true, amount: 0.8 })
  const [marked, setMarked] = useState(false)
  useEffect(() => {
    if (!word.current || !seen) return
    const mark = annotate(word.current, { type: "highlight", color: "var(--mark)", animate: !still, animationDuration: 520, iterations: 2, padding: 0 })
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
    // the mark is drawn beside the word, under it
    <em className="relative isolate inline-block not-italic [&>svg]:-z-1">
      <span ref={word} className={cn("inline-block px-[0.08em] leading-[0.98] transition-colors delay-150 duration-200", marked && "text-ink")}>{children}</span>
    </em>
  )
}
