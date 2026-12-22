import { MatchDesk } from "@/components/review/match-desk"
import { ReviewList } from "@/components/review/review-list"
import { RowDesk } from "@/components/review/row-desk"
import { Card } from "@/components/ui/card"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import type { ReviewWork } from "@/hooks/use-review-work"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import { rowCleanTitle } from "@/lib/rows"

type Props = {
  address: WorkspaceAddress
  work: ReviewWork
  /** A decision was made: focus goes to what opens next. */
  onMovingOn: () => void
}

/**
 * Where the record is built, one decision at a time: the stages and their list on the left, what
 * is open from it on the desk beside it. A small screen opens the desk over the list instead.
 */
export function ReviewPage({ address, work, onMovingOn }: Props) {
  const { ws, rows, items, judging, current, currentItem } = work
  const isMobile = useIsMobile()

  /** After a decision, the next one (or the one before, at the end) takes its place. */
  const moveOn = (ids: number[], decided: number, open: (id: number | null) => void) => {
    const i = ids.indexOf(decided)
    onMovingOn()
    open(ids[i + 1] ?? ids[i - 1] ?? null)
  }

  const documents = ws.data?.documents ?? {}
  const openRow = current ?? currentItem?.row
  let desk = null
  if (judging && currentItem) {
    const id = currentItem.match.link.id!
    desk = (
      <MatchDesk
        key={id}
        item={currentItem}
        documents={documents}
        position={`${items.indexOf(currentItem) + 1} of ${items.length}`}
        onOpenMatch={address.openMatch}
        onDecided={() => moveOn(items.map((it) => it.match.link.id!), id, address.openMatch)}
      />
    )
  } else if (!judging && current && ws.data) {
    desk = (
      <RowDesk
        key={current.id}
        row={current}
        documents={documents}
        commitments={ws.data.commitments}
        position={`${rows.indexOf(current) + 1} of ${rows.length}`}
        searching={work.searching}
        onSearch={(row) => void work.startSearch([row])}
        onDecided={() => moveOn(rows.map((r) => r.id), current.id, address.openRow)}
        onReview={address.reviewMatches}
      />
    )
  }

  const list = (
    <main id="main" tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col outline-none">
      <h1 className="sr-only">Review</h1>
      <ReviewList address={address} work={work} />
    </main>
  )

  if (isMobile) {
    return (
      <>
        {list}
        <Sheet open={!!desk} onOpenChange={(open) => !open && (judging ? address.openMatch(null) : address.openRow(null))}>
          <SheetContent className="gap-0 bg-background text-base data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
            <SheetHeader className="h-13 shrink-0">
              <SheetTitle className="sr-only">{openRow ? rowCleanTitle(openRow) : "Details"}</SheetTitle>
              <SheetDescription className="sr-only">Details of the selected promise</SheetDescription>
            </SheetHeader>
            <div className="min-h-0 flex-1 px-2 pb-2">{desk}</div>
          </SheetContent>
        </Sheet>
      </>
    )
  }
  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(17rem,22rem)_minmax(0,1fr)] gap-3">
      {list}
      <aside aria-label="Details" className="min-h-0 min-w-0">
        {/* a list with something in it opens its first item by itself */}
        {desk ?? (ws.data && !(judging ? items : rows).length && (
          <Card className="h-full items-center justify-center text-muted-foreground"><p>Nothing to open.</p></Card>
        ))}
      </aside>
    </div>
  )
}
