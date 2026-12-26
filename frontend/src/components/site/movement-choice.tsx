import { PauseIcon, PlayIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { usePrefs } from "@/lib/prefs"

/** Turns the animations on or off, whatever the device asks for. */
export function MovementChoice() {
  const { moves, setMoves } = usePrefs()
  const Icon = moves ? PauseIcon : PlayIcon
  return (
    <button
      type="button"
      onClick={() => setMoves(!moves)}
      className="flex h-12 cursor-pointer items-center justify-center gap-2 whitespace-nowrap pointer-coarse:h-13 rounded-full bg-soft px-4.5 text-[0.9375rem] font-[600] text-muted-foreground inset-ring inset-ring-border outline-offset-2 transition-colors hover:text-foreground focus-visible:outline-3 focus-visible:outline-ring"
    >
      <Icon className="size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />
      {moves ? "Stop animations" : "Play animations"}
    </button>
  )
}

/** Tells a visitor whose device asks for less movement, once, that there is some to see. */
export function MovementNote() {
  const { movesUnasked, setMoves } = usePrefs()
  if (!movesUnasked) return null
  return (
    <aside aria-label="Animations" className="panel fixed bottom-4 left-4 z-40 max-w-[min(23rem,calc(100vw-2rem))] p-4.5 print:hidden">
      <p className="leading-[1.4]">Your device asks for less motion, so the animations are off. You can change this at the bottom of the page.</p>
      <div className="mt-3.5 flex flex-wrap gap-2.5">
        <Button size="sm" onClick={() => setMoves(true)}>Play animations</Button>
        <Button size="sm" variant="secondary" onClick={() => setMoves(false)}>Keep them off</Button>
      </div>
    </aside>
  )
}
