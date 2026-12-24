import { SearchIcon } from "lucide-react"

import { useStrategyMap } from "@/api/hooks"
import { BulkActions } from "@/components/review/bulk-actions"
import { KindFilter } from "@/components/review/kind-filter"
import { MatchList } from "@/components/review/match-list"
import { RowList } from "@/components/review/row-list"
import { SelectAll } from "@/components/review/select-all"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import type { ReviewWork } from "@/hooks/use-review-work"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import { StrategyMapContext } from "@/lib/strategy-map"
import { useCanReview } from "@/lib/can-review"

type Props = { address: WorkspaceAddress; work: ReviewWork }

/** The left of the review: what can be done with the whole list, and the list. */
export function ReviewList({ address, work }: Props) {
  const { stage, unplaced, kind, q, headings } = address
  const { ws, rows, judging, checkedIds, left, bulk } = work
  /** A click in the list goes there at once, whatever is still leaving the desk. */
  const going = (open: (id: number) => void) => (id: number) => {
    if (work.leaving.stamp) work.leaving.skip()
    open(id)
  }
  const canReview = useCanReview()
  const cards = stage === "search" || stage === "done"
  const map = useStrategyMap(cards ? rows[0]?.group[0].document_id : undefined).data
  const ticked = rows.filter((r) => bulk.selected.has(r.id) && r.stage === "search")

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
      {/* a search or a filter changes the list without moving focus: say what it left */}
      <p role="status" className="sr-only">{!work.listing && !ws.isPlaceholderData && (judging ? `${left} left to judge` : `${rows.length} ${rows.length === 1 ? "promise" : "promises"} listed`)}</p>
      {judging ? (
        <div className="grid gap-2 px-1 pb-1.5">
          <div className="flex min-h-9.5 items-center gap-2.5 text-sm text-muted-foreground tabular-nums pointer-coarse:min-h-11">
            {!work.listing && <p>{checkedIds.size} checked</p>}
            {!work.listing && <p className="ml-auto">{left} {left === 1 ? "promise" : "promises"} left</p>}
            <KindFilter counts={work.kindCounts} kind={kind} onKind={address.setKind} small />
          </div>
          {/* room for it, so nothing moves when it comes */}
          <div className="h-1.5">{!work.listing && <Progress aria-label="Promises checked" value={checkedIds.size} max={Math.max(1, checkedIds.size + left)} getAriaValueText={() => `${checkedIds.size} of ${checkedIds.size + left}`} />}</div>
        </div>
      ) : (
      <div className="flex items-center gap-2.5 min-h-9.5 px-3.5 pointer-coarse:min-h-11">
        {rows.length > 0 && <SelectAll rows={rows} selected={bulk.selected} onSelectMany={bulk.selectMany} />}
        <KindFilter counts={work.kindCounts} kind={kind} onKind={address.setKind}>
        {bulk.selected.size > 0 ? (
          <BulkActions bulk={bulk} onFindEvidence={async () => { if (await work.startSearch(ticked)) bulk.clear() }} />
        ) : (
          <>
            {stage === "search" && rows.length > 0 && (
              <Button size="sm" disabled={!canReview || work.searching} onClick={() => void work.startSearch(rows)}>
                <SearchIcon />
                <span>Find <span className="sr-only">evidence for </span>all {rows.length}</span>
              </Button>
            )}
            {work.hiddenHeadings > 0 && (
              <Button size="sm" variant="ghost" onClick={() => address.showHeadings(true)}>
                Show {work.hiddenHeadings} {work.hiddenHeadings === 1 ? "heading" : "headings"}
              </Button>
            )}
            {headings && <Button size="sm" variant="ghost" onClick={() => address.showHeadings(false)}>Hide headings</Button>}
          </>
        )}
      </KindFilter>
      </div>
      )}

      {/* keyed: another stage starts at its top. the padding is room for a focus outline */}
      <div key={stage} data-tour="list" className="pane -mx-2 flex-1 scroll-py-2 overscroll-contain px-2 pt-1 pb-10 [mask:linear-gradient(#000_90%,transparent)] compact:[mask:none]">
        {ws.isError ? (
          <p role="alert" className="p-2.5 text-destructive">Could not load the workspace: {(ws.error as Error).message}</p>
        ) : work.listing || unplaced ? (
          <p role="status" className="p-2.5 text-muted-foreground">Loading…</p>
        ) : work.nothingRead ? (
          <div className="flex flex-col gap-1 p-2.5">
            <p className="type-head">Nothing extracted yet</p>
            <p className="text-muted-foreground">Use Ingest at the top to read a strategy PDF.</p>
          </div>
        ) : judging ? (
          <MatchList groups={work.groups} checked={checkedIds} cursor={address.matchId} onOpen={going(address.openMatch)} />
        ) : (
          <StrategyMapContext value={map}>
          <RowList
            rows={rows}
            cards={cards}
            filtered={q !== "" || kind !== "all"}
            showStage={stage === "all" || stage === "rejected"}
            cursor={address.rowId}
            selected={bulk.selected}
            onOpen={going(address.openRow)}
            onSelectMany={bulk.selectMany}
            onSearch={(r) => void work.startSearch([r])}
            searchDisabled={!canReview || work.searching}
            searching={work.searchingIds}
          />
          </StrategyMapContext>
        )}
      </div>
    </div>
  )
}
