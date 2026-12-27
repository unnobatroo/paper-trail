import { useEffect, useRef, useState } from "react"
import { CheckIcon, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

type Outcome = "copied" | "blocked"
const SAYS: Record<Outcome, string> = { copied: "Copied", blocked: "The browser blocked it" }

/** Puts a text on the clipboard and says so in its own place. In a narrow container only its icon shows, and a tooltip has the words. */
export function CopyButton({ icon: Icon, label, text }: { icon: LucideIcon; label: string; text: () => string }) {
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const button = useRef<HTMLButtonElement>(null)
  const [pointed, setPointed] = useState(false)
  const [wordless, setWordless] = useState(false)
  const look = () => setWordless(button.current?.offsetWidth === button.current?.offsetHeight)
  useEffect(() => {
    if (!outcome) return
    const timer = setTimeout(() => setOutcome(null), 1600)
    return () => clearTimeout(timer)
  }, [outcome])

  const copy = async () => {
    look()
    try {
      await navigator.clipboard.writeText(text())
      setOutcome("copied")
    } catch {
      setOutcome("blocked")
    }
  }
  return (
    <>
      {/* a finger points at nothing, so what came of it opens the tooltip too */}
      <Tooltip
        open={wordless && (pointed || !!outcome)}
        onOpenChange={(open) => {
          look()
          setPointed(open)
        }}
      >
        <TooltipTrigger closeOnClick={false} render={<Button ref={button} variant="secondary" size="pill" />} className="relative gap-2 px-4 font-semibold @max-[27rem]:w-12 @max-[27rem]:px-0" onClick={() => void copy()}>
          <span className={cn("flex items-center gap-2", outcome === "copied" && "invisible")}>
            <Icon strokeWidth={2.2} aria-hidden="true" />
            <span className="@max-[27rem]:sr-only">{outcome === "blocked" ? SAYS.blocked : label}</span>
          </span>
          {/* over the button's own words and padding, so it keeps its width and nothing beside it moves */}
          {outcome === "copied" && (
            <span className="absolute inset-0 flex items-center justify-center gap-1.5">
              <CheckIcon strokeWidth={2.6} aria-hidden="true" className="transition-[clip-path] duration-350 ease-settle [clip-path:inset(0)] starting:[clip-path:inset(0_100%_0_0)]" />
              <span className="@max-[27rem]:sr-only">{SAYS.copied}</span>
            </span>
          )}
        </TooltipTrigger>
        <TooltipContent>{outcome ? SAYS[outcome] : label}</TooltipContent>
      </Tooltip>
      {/* outside the button, whose own name changes: a screen reader would read that twice or not at all */}
      <span role="status" className="sr-only">{outcome && SAYS[outcome]}</span>
    </>
  )
}
