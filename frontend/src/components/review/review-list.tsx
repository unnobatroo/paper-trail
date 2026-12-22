import { SearchIcon } from "lucide-react"

import { BulkActions } from "@/components/review/bulk-actions"
import { KindFilter } from "@/components/review/kind-filter"
import { MatchList } from "@/components/review/match-list"
import { RowList } from "@/components/review/row-list"
import { SelectAll } from "@/components/review/select-all"
import { StageTabs } from "@/components/review/stage-tabs"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import type { ReviewWork } from "@/hooks/use-review-work"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import { useCanReview } from "@/lib/can-review"

type Props = { address: WorkspaceAddress; work: ReviewWork }

/** The left of the review: its stages, what can be done with the whole list, and the list. */
export function ReviewList({ address, work }: Props) {
  const { stage, unplaced, kind, q, headings } = address
  const { ws, rows, items, judging, bulk } = work
  const canReview = useCanReview()
  const listed = judging ? items.length : rows.length
  const noun = judging ? (listed === 1 ? "match" : "matches") : listed === 1 ? "promise" : "promises"
  const ticked = rows.filter((r) => bulk.selected.has(r.id) && r.stage === "search")
  const nothingRead = ["confirm", "search", "review", "done", "rejected"].every((s) => !work.counts[s])

  return (
    <Card className="gap-2.5 p-2.5! pb-0! compact:pb-2.5! min-h-0 flex-1">
      <StageTabs stage={stage} counts={work.counts} onStage={address.setStage} />
      {/* a search or a filter changes the list without moving focus: say what it left */}
      <p role="status" className="sr-only">{ws.data && !ws.isPlaceholderData && `${listed} ${noun} listed`}</p>
      <div className="flex items-center gap-2.5 px-2.5">
        {!judging && rows.length > 0 && <SelectAll rows={rows} selected={bulk.selected} onSelectMany={bulk.selectMany} />}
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

      {/* keyed: another stage starts at its top. the padding is room for a focus outline */}
      <div key={stage} data-tour="list" className="pane -mx-2.5 flex-1 scroll-py-2 border-t px-2.5 py-2">
        {ws.isError ? (
          <p role="alert" className="p-2.5 text-destructive">Could not load the workspace: {(ws.error as Error).message}</p>
        ) : !ws.data || unplaced ? (
          <p role="status" className="p-2.5 text-muted-foreground">Loading…</p>
        ) : nothingRead ? (
          <div className="flex flex-col gap-1 p-2.5">
            <p className="type-head">Nothing extracted yet</p>
            <p className="text-muted-foreground">Use Ingest at the top to read a strategy PDF.</p>
          </div>
        ) : judging ? (
          <MatchList items={items} cursor={address.matchId} onOpen={address.openMatch} />
        ) : (
          <RowList
            rows={rows}
            filtered={q !== "" || kind !== "all"}
            showStage={stage === "all" || stage === "rejected"}
            cursor={address.rowId}
            selected={bulk.selected}
            onOpen={address.openRow}
            onSelectMany={bulk.selectMany}
            onSearch={(r) => void work.startSearch([r])}
            searchDisabled={!canReview || work.searching}
            searching={work.searchingIds}
          />
        )}
      </div>
    </Card>
  )
}
