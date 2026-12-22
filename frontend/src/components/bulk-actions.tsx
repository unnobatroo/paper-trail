import { CheckIcon, SearchIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { useBulkActions } from "@/hooks/use-bulk-actions"
import { useCanReview } from "@/lib/can-review"

/** The bar over the list while rows are ticked: what can be done with all of them at once. */
export function BulkActions({ bulk, onFindEvidence }: {
  bulk: ReturnType<typeof useBulkActions>
  onFindEvidence: () => void
}) {
  const canReview = useCanReview()
  return (
    <div role="region" aria-label="Bulk actions" className="layer-surface flex min-w-0 items-center gap-x-1 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] @max-sm:[&_svg]:hidden @max-xs:[&_button]:px-1.5 @xl:gap-x-2 @xl:px-2 pointer-coarse:py-0">
      <span className="type-label shrink-0 px-1">{bulk.selected.size} selected</span>
      {/* right by the count: a long bar scrolls sideways, and this must stay in sight */}
      <Button size="sm" variant="ghost" onClick={bulk.clear}>Clear</Button>
      {bulk.mentions.length > 0 && (
        <>
          <Button size="sm" disabled={!canReview} onClick={() => bulk.askMentions("accept")}>
            <CheckIcon data-icon="inline-start" />
            Confirm {bulk.confirmRows}
          </Button>
          <Button size="sm" variant="ghost" disabled={!canReview} onClick={() => bulk.askMentions("reject")}>
            <XIcon data-icon="inline-start" />
            Reject
          </Button>
        </>
      )}
      {bulk.searchIds.length > 0 && (
        <Button size="sm" disabled={!canReview} onClick={onFindEvidence}>
          <SearchIcon data-icon="inline-start" />
          Find evidence {bulk.searchRows}
        </Button>
      )}
      {bulk.matchIds.length > 0 && (
        <>
          <Button size="sm" disabled={!canReview} onClick={() => bulk.askMatches("accept")}>
            <CheckIcon data-icon="inline-start" />
            Confirm matches
          </Button>
          <Button size="sm" variant="ghost" disabled={!canReview} onClick={() => bulk.askMatches("reject")}>
            <XIcon data-icon="inline-start" />
            Reject
          </Button>
        </>
      )}
    </div>
  )
}
