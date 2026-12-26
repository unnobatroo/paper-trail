import { useState } from "react"

import { SourceText } from "@/components/bilingual"
import { Button } from "@/components/ui/button"
import { readableQuote } from "@/lib/labels"
import { cn } from "@/lib/utils"

type Props = {
  children: string
  /** The part that matters: a cut quote starts there. */
  from?: string | null
  /** On a list of quotes: cut to three lines and not to six. */
  brief?: boolean
  /** Under the marker: the strategy's own words, as they are marked on its page. */
  marked?: boolean
  className?: string
}

/** Words copied from a source as they stand there, in the source typeface. A long quote is cut to a few lines until asked for. */
export function Quote({ children, from, brief = false, marked = false, className }: Props) {
  const text = readableQuote(children)
  // more than the lines hold, however wide they are
  const room = brief ? 300 : 420
  const long = text.length > room
  const [all, setAll] = useState(false)
  const cut = long && !all
  const start = cut && from ? startOf(text, readableQuote(from), room) : 0
  return (
    <figure
      className={cn(
        "type-source max-w-[min(75ch,100%)] wrap-anywhere",
        className,
        // the words run around the button, which stands at the end of the last line
        cut ? "shrink-0 overflow-hidden before:float-right before:h-[calc(100%-1lh)] print:h-auto" : "flex flex-col items-start gap-1",
        cut && (brief ? "h-[3lh]" : "h-[6lh]"),
      )}
    >
      {long && (
        <Button variant="link" size="sm" className={cn("h-6 p-0 font-sans focus-visible:underline focus-visible:ring-0 print:hidden", cut ? "float-right clear-right ml-2.5" : "order-last")} aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show less" : <><span className="font-normal" aria-hidden="true">…</span>Show all</>}
        </Button>
      )}
      <blockquote>
        <SourceText className={marked ? "marked" : undefined}>{start > 0 && "… "}{text.slice(start)}</SourceText>
      </blockquote>
    </figure>
  )
}

/** Where a part of a text starts, or a little earlier when too little follows to fill the lines. */
function startOf(text: string, part: string, room: number): number {
  const at = Math.min(text.indexOf(part), text.length - room)
  return at > 0 ? text.lastIndexOf(" ", at) + 1 : 0
}
