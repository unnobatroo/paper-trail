import { useMemo } from "react"
import { SearchIcon } from "lucide-react"

import { BulkActions } from "@/components/review/bulk-actions"
import { MatchList } from "@/components/review/match-list"
import { RowList } from "@/components/review/row-list"
import { SelectAll } from "@/components/review/select-all"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import type { ReviewWork } from "@/hooks/use-review-work"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import { keptPlace } from "@/lib/places"
import { useCanChangePromises } from "@/lib/can-review"
import { counted } from "@/lib/labels"

type Props = { address: WorkspaceAddress; work: ReviewWork }

/** The left of the review: what can be done with the whole list, and the list. */
export function ReviewList({ address, work }: Props) {
  const { stage, unplaced, kinds, q, headings } = address
  const { ws, rows, judging, checkedIds, left, bulk } = work
  const canSearch = useCanChangePromises()
  const place = useMemo(() => keptPlace(`review ${stage}`), [stage])
  const tickable = work.selectable && rows.length > 0
  const ticked = rows.filter((r) => bulk.selected.has(r.id) && r.stage === "search")

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
      {/* a search or a filter changes the list without moving focus: say what it left */}
      <p role="status" className="sr-only">{!work.listing && !ws.isPlaceholderData && (judging ? `${left} left to judge` : `${counted(rows.length, "promise")} listed`)}</p>
      {judging ? (
        <div className="grid gap-2 pb-1.5">
          <div className="flex min-h-5.5 justify-between text-sm text-muted-foreground tabular-nums">
            {!work.listing && <><p>{checkedIds.size} checked</p><p>{counted(left, "promise")} left</p></>}
          </div>
          {/* room for it, so nothing moves when it comes */}
          <div className="h-1.5">{!work.listing && <Progress aria-label="Promises checked" value={checkedIds.size} max={Math.max(1, checkedIds.size + left)} getAriaValueText={() => `${checkedIds.size} of ${checkedIds.size + left}`} />}</div>
        </div>
      ) : (tickable || work.hiddenHeadings > 0 || headings) && (
        <div className="flex min-h-9.5 flex-wrap items-center gap-x-2.5 px-3 pointer-coarse:min-h-11">
          {tickable && <SelectAll rows={rows} selected={bulk.selected} onSelectMany={bulk.selectMany} />}
          {tickable && bulk.selected.size > 0 ? (
            <BulkActions bulk={bulk} onFindEvidence={async () => { if (await work.startSearch(ticked)) bulk.clear() }} />
          ) : (
            <>
              {tickable && <span aria-hidden="true" className="mr-auto text-sm text-muted-foreground">Select all</span>}
              {stage === "search" && rows.length > 0 && (
                <Button size="sm" disabled={!canSearch || work.searching} onClick={() => void work.startSearch(rows)}>
                  <SearchIcon />
                  <span>Find <span className="sr-only">evidence for </span>all {rows.length}</span>
                </Button>
              )}
              {work.hiddenHeadings > 0 && (
                <Button size="sm" variant="ghost" onClick={() => address.showHeadings(true)}>
                  Show {counted(work.hiddenHeadings, "heading")}
                </Button>
              )}
              {headings && <Button size="sm" variant="ghost" onClick={() => address.showHeadings(false)}>Hide headings</Button>}
            </>
          )}
        </div>
      )}

      {/* keyed: another stage starts at its top */}
      <div key={stage} ref={place} data-tour="list" className="pane -mx-2 flex-1 px-2 scroll-py-2 overscroll-contain pt-1 pb-10">
        {work.listing || unplaced ? (
          <p role="status" className="p-2.5 text-muted-foreground">Loading…</p>
        ) : work.nothingRead ? (
          <div className="flex flex-col gap-1 p-2.5">
            <p className="type-head">Nothing extracted yet</p>
            <p className="text-muted-foreground">Use Ingest at the top to read a strategy.</p>
          </div>
        ) : judging ? (
          <MatchList groups={work.groups} checked={checkedIds} cursor={address.matchId} onOpen={work.leaving.past(address.openMatch)} />
        ) : (
          <RowList
            groups={work.groups}
            filtered={q !== "" || kinds.length > 0}
            cursor={address.rowId}
            onOpen={work.leaving.past(address.openRow)}
            selected={bulk.selected}
            onSelectMany={work.selectable ? bulk.selectMany : undefined}
            searching={work.searchingIds}
          />
        )}
      </div>
    </div>
  )
}
