import { useRef, type ReactNode } from "react"
import { useInView, useReducedMotion } from "motion/react"

import { cn } from "@/lib/utils"

type Props = {
  title: string
  text: string
  /** The picture stands to the left of the words. */
  flip?: boolean
  /** The picture. It plays while the scene is in sight, and is simply there where motion isn't wanted. */
  children: (scene: { on: boolean; still: boolean }) => ReactNode
}

/** A step of how it works: a few words, and a small stage that shows it. */
export function Scene({ title, text, flip = false, children }: Props) {
  const ref = useRef<HTMLElement>(null)
  const seen = useInView(ref, { amount: 0.55 })
  const still = !!useReducedMotion()
  const on = seen || still
  return (
    <section ref={ref} className={cn("mb-27.5 grid items-center gap-16 narrow:mb-16 narrow:grid-cols-1 narrow:gap-5", flip ? "grid-cols-[1.35fr_1fr]" : "grid-cols-[1fr_1.35fr]")}>
      <div className={cn("transition-opacity duration-350", flip && "order-2 narrow:order-0", !on && "opacity-55")}>
        <h2 className="mb-3.5 text-[clamp(1.875rem,3vw,2.625rem)] leading-[1.04] font-[660] tracking-[-0.05em]">{title}</h2>
        <p className="text-[1.1875rem] leading-[1.45] text-pretty text-foreground/80">{text}</p>
      </div>
      {/* a picture of what the words say */}
      <div aria-hidden="true" className="panel">
        <div className="relative h-100 rounded-[inherit] bg-background bg-[radial-gradient(var(--dots)_0.9px,transparent_1.1px)] bg-size-[1.375rem_1.375rem] overflow-clip text-[1.0625rem] narrow:h-80">
          {children({ on, still })}
        </div>
      </div>
    </section>
  )
}
