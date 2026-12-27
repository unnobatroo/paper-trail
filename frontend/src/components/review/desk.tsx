import type { ReactNode } from "react"

import { Half } from "@/components/review/half"
import { PageNumber } from "@/components/page-number"
import { SourcePage } from "@/components/source-page"
import { pageImage } from "@/lib/pages"
import { cn } from "@/lib/utils"

type Props = {
  /** The page of the strategy it is about: in the middle of the window, as on the promise's own page. */
  page?: { documentId: number; candidateId: number; page: number; pdfUrl?: string; topic?: string | null }
  children: ReactNode
  action?: ReactNode
}

/**
 * The desk, in the columns of a promise's own page: the page of the strategy, and beside it the cards, as high as what
 * is on them, with what to do about it right under them. Without a page of its own two halves lie side by side.
 * Where the desk is narrow it all stands one above the other. On a small screen it scrolls as one.
 */
export function Desk({ page, children, action }: Props) {
  const wide = "@min-[44rem]:gap-x-5 @min-[44rem]:grid @min-[44rem]:grid-cols-[minmax(0,1.25fr)_minmax(24rem,1fr)]"
  const pair = "relative -mx-1 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-1 scrollbar-none *:shrink-0 @max-[44rem]:pb-4 @max-[44rem]:scroll-fade compact:mask-none compact:flex-none compact:overflow-visible"
  return (
    <div className="@container h-full compact:overflow-x-clip compact:overflow-y-auto compact:scroll-fade">
      {page ? (
        <div className={cn("flex h-full flex-col gap-3 compact:h-auto @min-[44rem]:grid-rows-[minmax(0,max-content)_auto_minmax(0,1fr)]", wide)}>
          <div data-slot="desk-pair" className={cn(pair, "@min-[44rem]:contents")}>
            <div className="flex flex-col gap-3 @min-[44rem]:pane @min-[44rem]:col-start-2 @min-[44rem]:row-start-1 @min-[44rem]:-mx-3 @min-[44rem]:-mt-1 @min-[44rem]:px-3 @min-[44rem]:pt-1 @min-[44rem]:pb-4 @min-[44rem]:*:shrink-0">{children}</div>
            <Half
              labelledBy="desk-page"
              className="@min-[44rem]:col-start-1 @min-[44rem]:row-span-3 @min-[44rem]:row-start-1"
              picture={
                <div className="relative flex min-h-0 flex-1 flex-col overflow-clip rounded-[inherit] @max-[44rem]:min-h-[70svh]">
                  <h2 id="desk-page" className="sr-only">In the strategy</h2>
                  <SourcePage key={page.candidateId} {...page} />
                  <PageNumber image={pageImage(page.documentId, page.page)}>Page {page.page}</PageNumber>
                </div>
              }
            />
          </div>
          {action && <div className="shrink-0 @min-[44rem]:col-start-2 @min-[44rem]:row-start-2 compact:sticky compact:bottom-0 compact:z-3">{action}</div>}
        </div>
      ) : (
        <div className="flex h-full flex-col gap-5 compact:h-auto compact:gap-4">
          <div data-slot="desk-pair" className={cn(pair, wide, "@min-[44rem]:grid-rows-[minmax(0,1fr)] @min-[44rem]:overflow-visible")}>{children}</div>
          {action}
        </div>
      )}
    </div>
  )
}
