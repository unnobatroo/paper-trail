import type { ReactNode } from "react"
import { QuoteIcon } from "lucide-react"

import type { Candidate, WorkspaceRow } from "@/api/client"
import { Bilingual } from "@/components/bilingual"
import { Chip } from "@/components/chip"
import { KindLabel } from "@/components/kind-label"
import { PageLink } from "@/components/page-link"
import { Quote } from "@/components/quote"
import { Card, CardTitle } from "@/components/ui/card"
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
  children?: ReactNode
}

/** The promise on the desk: its name, and the strategy's own words for it. */
export function PromiseCard({ row, mention, pdfUrl, quote, picker, chips, children }: Props) {
  return (
    <Card aria-labelledby="desk-promise">
      <CardTitle id="desk-promise" icon={QuoteIcon} aside={<PageLink url={pdfUrl} page={mention.source_page} />}>The promise</CardTitle>
      {picker}
      <h3 data-detail-title tabIndex={-1} className="type-title outline-none">
        <Bilingual text={rowCleanTitle(row, mention)} en={mention.note?.title_en} />
      </h3>
      {quote && <Quote marked>{quote}</Quote>}
      {children}
      <div className="mt-auto flex flex-wrap gap-2">
        <Chip><KindLabel kind={row.kind} /></Chip>
        {chips}
      </div>
    </Card>
  )
}
