import { useState } from "react"

import { SourceText } from "@/components/bilingual"
import { Button } from "@/components/ui/button"
import { readableQuote } from "@/lib/labels"
import { cn } from "@/lib/utils"

const LONG = 420 // characters; about six lines

type Props = {
  children: string
  /** Under the marker: the strategy's own words, as they are marked on its page. */
  marked?: boolean
  className?: string
}

/** Words copied from a source as they stand there, in the source typeface. A long quote is cut to a few lines until asked for. */
export function Quote({ children, marked = false, className }: Props) {
  const text = readableQuote(children)
  const long = text.length > LONG
  const [all, setAll] = useState(false)
  return (
    <figure className="flex flex-col items-start gap-1">
      <blockquote className={cn("type-source max-w-[min(75ch,100%)] wrap-anywhere", long && !all && "line-clamp-6 print:line-clamp-none", className)}>
        <SourceText className={marked ? "marked" : undefined}>{text}</SourceText>
      </blockquote>
      {long && (
        <Button variant="link" size="sm" className="h-7 p-0 print:hidden" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show less" : "Show all"}
        </Button>
      )}
    </figure>
  )
}
