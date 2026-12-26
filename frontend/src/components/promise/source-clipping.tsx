import { ArchiveIcon, ArrowUpRightIcon } from "lucide-react"

import type { Schemas } from "@/api/client"
import { SourceText } from "@/components/bilingual"
import { EvidenceWarnings } from "@/components/evidence-bits"
import { SourceEntry } from "@/components/promise/source-entry"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { isSentence, longDay, readableQuote } from "@/lib/labels"
import { siteOf, type Recorded } from "@/lib/trail"

/** A source that shows the promise is moving: the whole of it leads there. */
export function SourceClipping({ source: { ev, savedCopy, relationship } }: { source: Recorded }) {
  return (
    <SourceEntry
      ev={ev}
      relationship={relationship}
      from={
        <>
          <span className="flex items-center gap-1">{siteOf(ev.url)}<ArrowUpRightIcon className="size-3.75" aria-hidden="true" /></span>
          {savedCopy?.has_quote && <SavedCopy copy={savedCopy} />}
        </>
      }
    >
      <h3 className="leading-[1.3] font-[620] tracking-[-0.022em]">
        <a href={ev.url} target="_blank" rel="noreferrer" className="underline-offset-3 after:absolute after:inset-0 hover:underline">
          <SourceText>{ev.title || siteOf(ev.url)}</SourceText>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </h3>
      {ev.status_excerpt && isSentence(ev.status_excerpt) && <SourceText className="font-source text-[1.0625rem] leading-[1.4] font-normal tracking-normal text-foreground/80 before:content-['„'] after:content-['”']">{readableQuote(ev.status_excerpt)}</SourceText>}
      {/* above the link that covers the whole */}
      <div className="relative w-fit empty:hidden"><EvidenceWarnings ev={ev} /></div>
    </SourceEntry>
  )
}

/** The way to the page as an archive kept it. */
function SavedCopy({ copy }: { copy: Schemas["SourceCopy"] }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<a href={copy.url} target="_blank" rel="noreferrer" />}
        className="relative inline-flex items-center gap-1 underline decoration-current/30 underline-offset-3 hover:text-foreground pointer-coarse:min-h-11"
      >
        <ArchiveIcon className="size-3.75" aria-hidden="true" />
        Saved copy, {longDay(copy.captured_at)}
        <span className="sr-only">. Kept by the Wayback Machine in case the council removes the page (opens in a new tab)</span>
      </TooltipTrigger>
      <TooltipContent>Kept by the Wayback Machine in case the council removes the page</TooltipContent>
    </Tooltip>
  )
}
