import { useState, type ReactNode } from "react"

import { SourceText } from "@/components/bilingual"
import { Button } from "@/components/ui/button"
import { readableQuote } from "@/lib/labels"
import { cn } from "@/lib/utils"

const LONG = 420 // characters; about six lines in a pane

/** A verbatim quote from a source, set on its own inset surface. A long one is cut to a few lines until asked for. */
export function Receipt({ children, className }: { children: ReactNode; className?: string }) {
  const text = typeof children === "string" ? readableQuote(children) : null
  const long = text !== null && text.length > LONG
  const [all, setAll] = useState(false)
  return (
    <figure className={cn("layer-surface flex flex-col items-start gap-1 px-4 py-3", className)}>
      <blockquote className={cn("type-body max-w-prose", long && !all && "line-clamp-6")}>“<SourceText>{text ?? children}</SourceText>”</blockquote>
      {long && (
        <Button variant="link" size="sm" className="h-6 p-0" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show less" : "Show all"}
        </Button>
      )}
    </figure>
  )
}
