import type { ReactNode } from "react"
import { useReducedMotionConfig } from "motion/react"
import { ArrowUpRightIcon } from "lucide-react"

import type { Candidate, WorkspaceRow } from "@/api/client"
import { Bilingual } from "@/components/bilingual"
import { KindLabel } from "@/components/kind-label"
import { PageLink } from "@/components/page-link"
import { Quote } from "@/components/quote"
import { Half, HalfTitle } from "@/components/review/half"
import { SourcePage } from "@/components/source-page"
import { TopicTag } from "@/components/topic-tag"
import { pageLink } from "@/lib/labels"
import { rowCleanTitle } from "@/lib/rows"
import { cn } from "@/lib/utils"

type Props = {
  row: WorkspaceRow
  /** The mention that speaks for the row here. */
  mention: Candidate
  pdfUrl?: string
  /** The strategy's words to show, when they say more than the title does. */
  quote: string | null
  /** Which mention is shown, where there are several to choose from. */
  picker?: ReactNode
  /** What to do about it, at the end of its first line. */
  actions?: ReactNode
  /** What stands beside its topic and type, under the words. */
  facts?: ReactNode
  /** Picture its place in the strategy above the words. */
  pictured?: boolean
  /** The stamp comes down here when it is decided. */
  stamped?: boolean
  children?: ReactNode
}

/** The promise on the desk: where it stands in the strategy, its name, and the strategy's own words for it. */
export function PromiseHalf({ row, mention, pdfUrl, quote, picker, actions, facts, pictured = false, stamped, children }: Props) {
  const still = useReducedMotionConfig()
  const href = pageLink(pdfUrl, mention.source_page)
  return (
    <Half
      labelledBy="desk-promise"
      stamped={stamped}
      picture={pictured && (
        // it fills what the words leave, and shrinks before they have to scroll
        <div className="flex min-h-[min(12rem,20svh)] flex-1 flex-col overflow-clip rounded-t-[inherit] border-b @max-[44rem]:h-60 @max-[44rem]:flex-none narrow:h-37.5 narrow:min-h-0">
          <SourcePage key={mention.id} candidateId={mention.id!} pdfUrl={pdfUrl} page={mention.source_page} topic={row.topic} peep fresh={!still} />
        </div>
      )}
    >
      {/* on a phone the X lies at the end of this line */}
      <div className={cn("-my-1 flex min-h-9.5 flex-wrap items-center justify-between gap-x-4 gap-y-2 text-base text-muted-foreground", !pictured && "compact:pr-11")}>
        <h2 id="desk-promise" className="sr-only">The promise, page {mention.source_page}</h2>
        {picker ? (
          <span className="flex min-w-0 items-center">
            {picker}
            {href && <a href={href} target="_blank" rel="noreferrer" title="Open the page" aria-label={`Open page ${mention.source_page} in a new tab`} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-soft hover:text-foreground pointer-coarse:size-10.5"><ArrowUpRightIcon className="size-4" aria-hidden="true" /></a>}
          </span>
        ) : <PageLink url={pdfUrl} page={mention.source_page} />}
        {actions && <span className="flex flex-wrap items-center gap-2 empty:hidden">{actions}</span>}
      </div>
      <HalfTitle takesFocus><Bilingual text={rowCleanTitle(row, mention)} en={mention.note?.title_en} /></HalfTitle>
      {quote && <Quote marked topic={row.topic}>{quote}</Quote>}
      {/* what else is known of it, in one place */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
        {row.topic && <TopicTag plain code={row.topic} className="hidden compact:flex" />}
        <KindLabel kind={row.kind} />
        {facts}
      </div>
      {children}
    </Half>
  )
}
