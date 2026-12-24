import type { ReactNode } from "react"

import { SourceText } from "@/components/bilingual"
import { OWN_REPORT, isSentence, readableQuote } from "@/lib/labels"
import { siteOf, type Recorded } from "@/lib/trail"
import { cn } from "@/lib/utils"

/** A source as a cutting. Without one it is only the shape of a cutting: it claims nothing. */
export function Cutting({ source, large = false }: { source: Recorded | undefined; large?: boolean }) {
  const quote = large && source?.ev.status_excerpt
  return (
    <div className={cn("grid gap-1.5 rounded-xl bg-card shadow-card", large ? "p-6.5" : "px-5 py-4.5")}>
      {source ? (
        <>
          <b className={cn("line-clamp-2 leading-[1.3] font-[620] tracking-[-0.022em]", large && "text-xl")}><SourceText>{source.ev.title || siteOf(source.ev.url)}</SourceText></b>
          {quote && isSentence(quote) && <SourceText className="line-clamp-4 font-source text-[1.0625rem] leading-[1.4] font-normal tracking-normal text-foreground/80">{readableQuote(quote)}</SourceText>}
          <small className="text-sm text-muted-foreground">{siteOf(source.ev.url)}{source.ev.progress_report && ` · ${OWN_REPORT}`}</small>
        </>
      ) : (
        <>
          <Bar className="w-3/4" />
          {large && <><Bar className="mt-2 w-full opacity-60" /><Bar className="w-5/6 opacity-60" /></>}
          <Bar className="mt-1 w-1/4 opacity-60" />
        </>
      )}
    </div>
  )
}

const Bar = ({ className }: { className: string }): ReactNode => <span className={cn("h-3 rounded-full bg-soft-strong", className)} />
