import { useEffect, useRef, useState } from "react"

import { useCandidateHighlight } from "@/api/hooks"
import { SourceFrame } from "@/components/source-frame"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

type Props = {
  candidateId: number
  /** The strategy's own address, used when the page can't be drawn here. */
  pdfUrl?: string
  page: number
  /** Fill the card it stands in from edge to edge, instead of standing in it as a picture. */
  flush?: boolean
}

/**
 * The page a quote was read from, drawn by the API, with the quote marked: a reviewer checks it
 * where it was written, and sees at once which words are meant. If the page can't be drawn (the
 * source is down, or isn't a pdf) the strategy's own viewer takes its place.
 */
export function SourcePage({ candidateId, pdfUrl, page, flush = false }: Props) {
  const highlight = useCandidateHighlight(candidateId)
  const scroller = useRef<HTMLDivElement>(null)
  const [drawn, setDrawn] = useState(false)
  const [broken, setBroken] = useState(false)

  // once the page has its size, bring the marked words into view, a little below the top
  useEffect(() => {
    const first = highlight.data?.boxes[0]
    const el = scroller.current
    if (drawn && first && el) el.scrollTo({ top: first.y * el.scrollHeight - el.clientHeight / 3 })
  }, [drawn, highlight.data])

  // the page could not be drawn, or the drawing could not be fetched: the pdf's own viewer instead
  if (highlight.isError || broken) return pdfUrl ? <SourceFrame url={pdfUrl} page={page} /> : null
  if (!highlight.data) return <Skeleton className={cn("min-h-60 w-full flex-1 rounded-lg", flush && "rounded-none")} />

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* focusable, so the page can be scrolled from the keyboard in every browser */}
      <section
        ref={scroller}
        aria-label={`Source page ${page}`}
        tabIndex={0}
        className={cn(
          "relative min-h-60 flex-1 overflow-auto compact:max-h-[60svh] rounded-lg border bg-white motion-safe:scroll-smooth focus-visible:-outline-offset-2",
          flush && "rounded-none border-x-0 border-b-0",
        )}
      >
        <div className="relative">
          <img
            src={highlight.data.image_url}
            alt={`Page ${page} of the strategy`}
            onLoad={() => setDrawn(true)}
            onError={() => setBroken(true)}
            className="block w-full"
          />
          {highlight.data.boxes.map((b, i) => (
            <span
              key={i}
              data-slot="highlight"
              aria-hidden="true"
              className="pointer-events-none absolute rounded-[2px] bg-[#f4ea5b] mix-blend-multiply"
              style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }}
            />
          ))}
        </div>
      </section>
      {!highlight.data.found && (
        <p role="note" className="px-4 pb-3 text-sm text-muted-foreground">
          The words of this quote aren't in the page's text, so none are marked.
        </p>
      )}
    </div>
  )
}
