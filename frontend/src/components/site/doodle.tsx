import { DOODLES } from "@/assets/doodles"
import { cn } from "@/lib/utils"

/** A small drawing by hand, in the colour of the words around it. */
export function Doodle({ name, className }: { name: keyof typeof DOODLES; className?: string }) {
  const { box, d } = DOODLES[name]
  return (
    <svg viewBox={box} fill="currentColor" aria-hidden="true" className={cn("shrink-0", className)}>
      <path d={d} />
    </svg>
  )
}
