import type { ReactNode } from "react"
import { useReducedMotion } from "motion/react"

import type { Candidate, WorkspaceRow } from "@/api/client"
import { Bilingual } from "@/components/bilingual"
import { Chip } from "@/components/chip"
import { KindLabel } from "@/components/kind-label"
import { PageLink } from "@/components/page-link"
import { Quote } from "@/components/quote"
import { Half, HalfName, HalfTitle } from "@/components/review/half"
import { SourcePage } from "@/components/source-page"
import { rowCleanTitle } from "@/lib/rows"

type Props = {
  row: WorkspaceRow
  /** The mention that speaks for the row here. */
  mention: Candidate
  pdfUrl?: string
  /** The strategy's words to show, when they say more than the title does. */
  quote: string | null
  /** Which mention is shown, where there are several to choose from. */
  picker?: ReactNode
  /** What else is known about it, beside its type. */
  chips?: ReactNode
  /** Picture its place in the strategy above the words. */
  pictured?: boolean
  /** The stamp comes down here when it is decided. */
  stamped?: boolean
  children?: ReactNode
}

/** The promise on the desk: where it stands in the strategy, its name, and the strategy's own words for it. */
export function PromiseHalf({ row, mention, pdfUrl, quote, picker, chips, pictured = false, stamped, children }: Props) {
  const still = useReducedMotion()
  return (
    <Half
      side="left"
      labelledBy="desk-promise"
      stamped={stamped}
      picture={pictured && (
        <div className="flex h-[52%] shrink-0 flex-col overflow-clip rounded-t-[inherit] border-b @max-[44rem]:h-60 narrow:h-37.5">
          <SourcePage key={mention.id} candidateId={mention.id!} pdfUrl={pdfUrl} page={mention.source_page} peep fresh={!still} />
        </div>
      )}
    >
      <HalfName id="desk-promise">The promise, <PageLink url={pdfUrl} page={mention.source_page} lower /></HalfName>
      {picker}
      <HalfTitle takesFocus><Bilingual text={rowCleanTitle(row, mention)} en={mention.note?.title_en} /></HalfTitle>
      {quote && <Quote marked>{quote}</Quote>}
      {children}
      <div className="mt-auto flex flex-wrap gap-2 pt-1">
        <Chip><KindLabel kind={row.kind} /></Chip>
        {chips}
      </div>
    </Half>
  )
}
