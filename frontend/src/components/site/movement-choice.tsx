import { PauseIcon, PlayIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { usePrefs } from "@/lib/prefs"

/** Turns the animations on or off, whatever the device asks for. */
export function MovementChoice() {
  const { moves, setMoves } = usePrefs()
  const Icon = moves ? PauseIcon : PlayIcon
  const label = moves ? "Stop animations" : "Play animations"
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setMoves(!moves)}
      className="grid size-12 cursor-pointer place-items-center pointer-coarse:size-13 rounded-full bg-soft text-muted-foreground inset-ring inset-ring-border outline-offset-2 transition-colors hover:text-foreground focus-visible:outline-3 focus-visible:outline-ring"
    >
      <Icon className="size-4.5" strokeWidth={2.4} aria-hidden="true" />
    </button>
  )
}

/** Tells a visitor whose device asks for less movement, once, that there is some to see. */
export function MovementNote() {
  const { movesUnasked, setMoves } = usePrefs()
  if (!movesUnasked) return null
  return (
    <aside aria-label="Animations" className="panel fixed bottom-4 left-4 z-40 max-w-[min(23rem,calc(100vw-2rem))] p-4.5 print:hidden">
      <p className="leading-normal">Animations are off, as your device asks. You can change that at the bottom of most pages.</p>
      <div className="mt-3.5 flex flex-wrap gap-2.5">
        <Button size="sm" onClick={() => setMoves(true)}>Play animations</Button>
        <Button size="sm" variant="secondary" onClick={() => setMoves(false)}>Keep animations off</Button>
      </div>
    </aside>
  )
}
