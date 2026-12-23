import { useEffect, useState } from "react"

import { DeskStack } from "@/components/review/half"
import { MatchDesk } from "@/components/review/match-desk"
import { ReviewList } from "@/components/review/review-list"
import { RowDesk } from "@/components/review/row-desk"
import { StageTabs } from "@/components/review/stage-tabs"
import { Notice } from "@/components/site/notice"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import type { ReviewWork } from "@/hooks/use-review-work"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import type { Stage } from "@/lib/labels"
import { rowCleanTitle } from "@/lib/rows"
import { STAMP_STAYS, SLIDES_AWAY, type VerdictStamp } from "@/lib/verdict-stamp"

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

  const { stamp, putDown } = useVerdictStamp()
  /** After a decision, the next one (or the one before, at the end) takes its place. */
  const moveOn = (ids: number[], decided: number, open: (id: number | null) => void, verdict: VerdictStamp) => {
    const i = ids.indexOf(decided)
    onMovingOn()
    putDown(verdict)
    open(ids[i + 1] ?? ids[i - 1] ?? null)
  }

  const documents = ws.data?.documents ?? {}
  const openRow = current ?? currentItem?.row
  let desk = null
  let open: number | undefined
  if (judging && currentItem) {
    const id = currentItem.match.link.id!
    open = id
    desk = (
      <MatchDesk
        item={currentItem}
        documents={documents}
        position={`${items.indexOf(currentItem) + 1} of ${items.length}`}
        covered={!!stamp}
        onOpenMatch={address.openMatch}
        onDecided={(verdict) => moveOn(items.map((it) => it.match.link.id!), id, address.openMatch, verdict)}
      />
    )
  } else if (!judging && current && ws.data) {
    open = current.id
    desk = (
      <RowDesk
        row={current}
        documents={documents}
        commitments={ws.data.commitments}
        position={`${rows.indexOf(current) + 1} of ${rows.length}`}
        searching={work.searching}
        onSearch={(row) => void work.startSearch([row])}
        covered={!!stamp}
        onDecided={(verdict) => moveOn(rows.map((r) => r.id), current.id, address.openRow, verdict)}
        onReview={address.reviewMatches}
      />
    )
  }

  // a list with something in it opens its first item by itself
  const empty = ws.data && !ws.isPlaceholderData && !(judging ? items : rows).length
  const pile = <DeskStack id={open} stamp={stamp}>{desk}</DeskStack>

  return (
    <main id="main" tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col gap-5 overflow-x-clip px-4 pt-2 pb-4 outline-none compact:gap-3.5 compact:px-0">
      <div className="flex flex-wrap items-end justify-between gap-x-4.5 gap-y-3">
        <h1 className="text-[clamp(1.875rem,3.2vw,2.75rem)] leading-none font-[660] tracking-[-0.06em]">{QUESTIONS[address.stage as Stage] ?? "All promises"}</h1>
        <StageTabs stage={address.stage} counts={work.counts} onStage={address.setStage} />
      </div>
      {isMobile ? (
        <>
          <ReviewList address={address} work={work} />
          <Sheet open={!!desk} onOpenChange={(open) => !open && (judging ? address.openMatch(null) : address.openRow(null))}>
            <SheetContent className="gap-0 bg-background text-base data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
              <SheetHeader className="h-13 shrink-0">
                <SheetTitle className="sr-only">{openRow ? rowCleanTitle(openRow) : "Details"}</SheetTitle>
                <SheetDescription className="sr-only">Details of the selected promise</SheetDescription>
              </SheetHeader>
              <div className="relative min-h-0 flex-1 overflow-x-clip px-2">{pile}</div>
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(16.5rem,19rem)_minmax(0,1fr)] gap-7">
          <ReviewList address={address} work={work} />
          <aside aria-label="Details" className="relative min-h-0 min-w-0">
            {empty ? <Notice title="That’s all of them."><p>Nothing is waiting for you here.</p></Notice> : pile}
          </aside>
        </div>
      )}
    </main>
  )
}

/** What a person answers in each stage. */
const QUESTIONS: Record<Stage, string> = {
  confirm: "Is this a promise?",
  search: "What should we look up?",
  review: "Does this source show it?",
  done: "What’s on record",
  rejected: "Not a promise",
}

/** The stamp on what was just decided, until that has left the desk. */
function useVerdictStamp() {
  const [stamp, setStamp] = useState<VerdictStamp | null>(null)
  useEffect(() => {
    if (!stamp) return
    const timer = setTimeout(() => setStamp(null), (STAMP_STAYS + SLIDES_AWAY) * 1000)
    return () => clearTimeout(timer)
  }, [stamp])
  // a new one each time: two of the same kind in a row are two stamps
  return { stamp, putDown: (verdict: VerdictStamp) => setStamp({ ...verdict }) }
}
