import { FileTextIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { PageLink } from "@/components/page-link"
import { GapsCard } from "@/components/promise/gaps-card"
import { Glance } from "@/components/promise/glance"
import { PromiseHead } from "@/components/promise/promise-head"
import { TrailCard } from "@/components/promise/trail-card"
import { UseCard } from "@/components/promise/use-card"
import { SourcePage } from "@/components/source-page"
import { Card, CardTitle } from "@/components/ui/card"

type Props = {
  row: WorkspaceRow
  documents: Record<string, string>
  onOverview: () => void
  /** Open it where it can be worked on. */
  onReview: () => void
}

/**
 * One promise on a page of its own, to link to and to cite: the page of the strategy it stands on,
 * and its trail from there to the sources a person confirmed. On a wide screen each column scrolls
 * by itself, so the strategy's page stays in view while the trail is read.
 */
export function PromisePage({ row, documents, onOverview, onReview }: Props) {
  const promises = row.group.filter((m) => m.review_status === "accepted")
  const first = promises[0]
  const pdfUrl = documents[String(first.document_id)]

  return (
    <article
      aria-labelledby="commitment-title"
      className="grid gap-3 @min-[50rem]:grid-cols-2 @min-[69rem]:h-full @min-[69rem]:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_minmax(16rem,3fr)] @min-[69rem]:grid-rows-[auto_minmax(0,1fr)] print:block! print:space-y-3"
    >
      <PromiseHead row={row} first={first} onOverview={onOverview} />

      <Card
        aria-labelledby="promise-source"
        className="h-[60svh] gap-0 overflow-hidden p-0! @min-[50rem]:sticky @min-[50rem]:top-0 @min-[50rem]:h-[calc(100svh-6.5rem)] @min-[69rem]:static @min-[69rem]:h-auto @min-[69rem]:compact:h-[90svh] print:hidden"
      >
        <CardTitle id="promise-source" icon={FileTextIcon} className="px-4.5 py-3.5" aside={<PageLink url={pdfUrl} page={first.source_page} />}>
          In the strategy
        </CardTitle>
        <SourcePage key={first.id} candidateId={first.id!} pdfUrl={pdfUrl} page={first.source_page} flush />
      </Card>

      <TrailCard row={row} promises={promises} documents={documents} />

      <div className="flex min-w-0 flex-col gap-3 rounded-2xl @min-[50rem]:col-span-full @min-[69rem]:pane @min-[69rem]:col-span-1">
        <UseCard row={row} onReview={onReview} />
        {row.trail.map((t) => <Glance key={t.commitment.id} t={t} named={row.trail.length > 1} />)}
        {row.trail.map((t) => <GapsCard key={t.commitment.id} gaps={t.gaps} />)}
      </div>
    </article>
  )
}
