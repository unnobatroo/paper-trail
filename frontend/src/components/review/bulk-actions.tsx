import { SearchIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import type { useBulkActions } from "@/hooks/use-bulk-actions"
import { useCanChangePromises, useCanReview } from "@/lib/can-review"

type Props = { bulk: ReturnType<typeof useBulkActions>; onFindEvidence: () => void }

/** The bar over the list while rows are ticked: what can be done with all of them at once. */
export function BulkActions({ bulk, onFindEvidence }: Props) {
  const canReview = useCanReview()
  const canChange = useCanChangePromises()
  return (
    <div role="region" aria-label="Bulk actions" className="flex min-w-0 flex-1 items-center gap-1 scroll-fade-x overflow-x-auto p-0.5 [scrollbar-width:none]">
      <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{bulk.selected.size} selected</span>
      {/* right by the count: a long bar scrolls sideways, and this must stay in sight */}
      <Button size="icon-sm" variant="ghost" aria-label="Clear the selection" title="Clear the selection" onClick={bulk.clear}><XIcon /></Button>
      <span className="ml-auto flex gap-1">
        {bulk.mentions.length > 0 && (
          <>
            <Button size="sm" disabled={!canChange} onClick={() => bulk.askMentions("accept")}>Confirm {bulk.confirmRows}</Button>
            <Button size="sm" variant="destructive" disabled={!canChange} onClick={() => bulk.askMentions("reject")}>Reject</Button>
          </>
        )}
        {bulk.searchIds.length > 0 && (
          <Button size="sm" disabled={!canChange} onClick={onFindEvidence}>
            <SearchIcon />
            Find evidence {bulk.searchRows}
          </Button>
        )}
        {bulk.matchIds.length > 0 && (
          <>
            <Button size="sm" disabled={!canReview} onClick={() => bulk.askMatches("accept")}>Confirm matches</Button>
            <Button size="sm" variant="destructive" disabled={!canReview} onClick={() => bulk.askMatches("reject")}>Reject</Button>
          </>
        )}
      </span>
    </div>
  )
}
