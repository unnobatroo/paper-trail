import { useEffect, useState } from "react"
import { CheckIcon, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

type Outcome = "copied" | "blocked"
const SAYS: Record<Outcome, string> = { copied: "Copied", blocked: "The browser blocked it" }

/** Puts a text on the clipboard and says so in its own place. */
export function CopyButton({ icon: Icon, label, text }: { icon: LucideIcon; label: string; text: () => string }) {
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  useEffect(() => {
    if (!outcome) return
    const timer = setTimeout(() => setOutcome(null), 1600)
    return () => clearTimeout(timer)
  }, [outcome])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text())
      setOutcome("copied")
    } catch {
      setOutcome("blocked")
    }
  }
  return (
    <>
      <Button variant="secondary" size="pill" className="relative gap-2 px-4.5 font-[570]" onClick={() => void copy()}>
        <span className={cn("flex items-center gap-2", outcome === "copied" && "invisible")}>
          <Icon strokeWidth={2.2} aria-hidden="true" />
          {outcome === "blocked" ? SAYS.blocked : label}
        </span>
        {/* over the button's own words and padding, so it keeps its width and nothing beside it moves */}
        {outcome === "copied" && (
          <span className="absolute inset-0 flex items-center justify-center gap-1.5">
            <CheckIcon strokeWidth={2.6} aria-hidden="true" className="transition-[clip-path] duration-350 ease-settle [clip-path:inset(0)] motion-safe:starting:[clip-path:inset(0_100%_0_0)]" />
            {SAYS.copied}
          </span>
        )}
      </Button>
      {/* outside the button, whose own name changes: a screen reader would read that twice or not at all */}
      <span role="status" className="sr-only">{outcome && SAYS[outcome]}</span>
    </>
  )
}
