import { useLayoutEffect, useRef, useState } from "react"

import { useCandidateHighlight } from "@/api/hooks"
import { Strokes } from "@/components/paper/paper"
import { SourceFrame } from "@/components/source-frame"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

type Props = {
  candidateId: number
  /** The strategy's own address, used when the page can't be drawn here. */
  pdfUrl?: string
  page: number
  /** Only a glimpse of it, from closer by: the quote's own lines and a little around them. */
  peep?: boolean
  /** The topic whose marker it is. */
  topic?: string | null
  /** The marker runs along the quote as it appears. */
  fresh?: boolean
}

/**
 * The page a quote was read from, drawn by the API, with the quote marked: a reviewer checks it
 * where it was written, and sees at once which words are meant. If the page can't be drawn (the
 * source is down, or isn't a pdf) the strategy's own viewer takes its place.
 */
export function SourcePage({ candidateId, pdfUrl, page, topic, peep = false, fresh = false }: Props) {
  const highlight = useCandidateHighlight(candidateId)
  const scroller = useRef<HTMLDivElement>(null)
  const [drawn, setDrawn] = useState(false)
  const [broken, setBroken] = useState(false)

  // once the page has its size, bring the marked words into view, a little below the top. before
  // it is painted: nobody sees it scroll
  useLayoutEffect(() => {
    const first = highlight.data?.boxes[0]
    const el = scroller.current
    if (!drawn || !first || !el) return
    const top = first.y * el.scrollHeight - el.clientHeight / 3
    // a page that would move only a little stays at its top: nothing of its heading is cut off
    el.scrollTop = top < el.clientHeight / 4 ? 0 : top
  }, [drawn, highlight.data])

  // the page could not be drawn, or the drawing could not be fetched: the pdf's own viewer instead
  if (highlight.isError || broken) return pdfUrl ? <SourceFrame url={pdfUrl} page={page} /> : null
  if (!highlight.data) return <Skeleton className="min-h-60 w-full flex-1 rounded-none" />

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* focusable, so the page can be scrolled from the keyboard in every browser */}
      <section
        ref={scroller}
        aria-label={`Source page ${page}`}
        tabIndex={0}
        className={cn("light relative flex-1 overflow-x-clip overflow-y-auto scroll-fade scrollbar-none bg-[color-mix(in_srgb,#fff_calc(var(--paper-light)*100%),#000)] focus-visible:-outline-offset-3", peep ? "min-h-0" : "min-h-60 compact:max-h-[60svh]")}
      >
        <div className={cn("relative", peep && "-left-[9%] w-[118%]")}>
          <img
            // fetched ahead it is there already, and then it shows in the first frame
            ref={(img) => { if (img?.complete && img.naturalWidth > 0) setDrawn(true) }}
            src={highlight.data.image_url}
            alt={`Page ${page} of the strategy`}
            onLoad={() => setDrawn(true)}
            onError={() => setBroken(true)}
            className={cn("block w-full brightness-(--paper-light)", !drawn && "opacity-0")}
          />
          {drawn && <Strokes topic={topic} lines={highlight.data.boxes} stroke={{ drawn: true, fresh, delay: 0.2, duration: 0.8 }} />}
        </div>
      </section>
      {!highlight.data.found && (
        <p role="note" className="px-4 pb-2 text-sm text-muted-foreground">
          This quote isn’t in the page’s text, so nothing is marked.
        </p>
      )}
    </div>
  )
}
