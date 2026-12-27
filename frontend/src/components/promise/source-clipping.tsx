import { useState } from "react"
import { ArchiveIcon, ArrowUpRightIcon } from "lucide-react"

import type { Schemas } from "@/api/client"
import { SourceText } from "@/components/bilingual"
import { EvidenceWarnings, ProjectCodes } from "@/components/evidence-bits"
import { SourceEntry } from "@/components/promise/source-entry"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { isSentence, longDay, readableQuote, saysMore } from "@/lib/labels"
import { siteOf, titleOf, type Recorded } from "@/lib/trail"
import { cn } from "@/lib/utils"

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
      <h3 className="font-semibold tracking-[-0.022em]">
        <a href={ev.url} target="_blank" rel="noreferrer" title={titleOf(ev)} className="line-clamp-2 underline-offset-3 after:absolute after:inset-0 hover:underline">
          <SourceText>{titleOf(ev)}</SourceText>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </h3>
      {/* above the link that covers the whole */}
      <div className="relative w-fit empty:hidden"><EvidenceWarnings ev={ev} /></div>
      {ev.status_excerpt && isSentence(ev.status_excerpt) && saysMore(ev.status_excerpt, ev.title) && <Excerpt text={readableQuote(ev.status_excerpt)} />}
      <ProjectCodes ev={ev} />
    </SourceEntry>
  )
}

/** About three lines of it. */
const SHORT = 190

/** What the source says. A long one opens on request, so that it doesn't fill the card. */
function Excerpt({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const long = text.length > SHORT
  return (
    <div>
      <SourceText className={cn("font-source text-lg leading-[1.55] font-normal tracking-normal text-foreground/80 before:content-['„'] after:content-['”']", long && !open && "line-clamp-3")}>{text}</SourceText>
      {/* above the link that covers the whole */}
      {long && <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="relative text-sm text-muted-foreground underline decoration-current/30 underline-offset-3 hover:text-foreground pointer-coarse:min-h-11">{open ? "Show less" : "Show all"}</button>}
    </div>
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
