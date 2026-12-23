import { useEffect, useState } from "react"
import { CheckIcon, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"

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
      <Button variant="secondary" size="pill" className="gap-2 px-4.5 font-[570]" onClick={() => void copy()}>
        {outcome === "copied" ? <CheckIcon strokeWidth={2.6} aria-hidden="true" className="transition-[clip-path] duration-250 ease-settle [clip-path:inset(0)] motion-safe:starting:[clip-path:inset(0_100%_0_0)]" /> : <Icon strokeWidth={2.2} aria-hidden="true" />}
        {/* as wide as the longer of its two usual names, so nothing beside it moves */}
        <span className="grid *:[grid-area:1/1]">
          <span>{outcome ? SAYS[outcome] : label}</span>
          {[label, SAYS.copied].map((name) => <span key={name} aria-hidden="true" className="invisible">{name}</span>)}
        </span>
      </Button>
      {/* outside the button, whose own name changes: a screen reader would read that twice or not at all */}
      <span role="status" className="sr-only">{outcome && SAYS[outcome]}</span>
    </>
  )
}
