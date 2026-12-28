import { useLayoutEffect, useRef, type ReactNode, type Ref } from "react"
import { RotateCwIcon } from "lucide-react"
import { Link, useLocation } from "react-router"

import { DeskStack } from "@/components/review/half"
import { FilterPill } from "@/components/filter-pill"
import { KindFilter } from "@/components/review/kind-filter"
import { ListSearch } from "@/components/list/list-search"
import { MatchDesk } from "@/components/review/match-desk"
import { MessageList } from "@/components/review/message-list"
import { ReaderDesk } from "@/components/review/reader-desk"
import { ReviewList } from "@/components/review/review-list"
import { RowDesk } from "@/components/review/row-desk"
import { BackButton, BackToList } from "@/components/site/back-to-list"
import { Notice } from "@/components/site/notice"
import { Button, buttonVariants } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import type { Inbox } from "@/hooks/use-inbox"
import type { ReviewWork } from "@/hooks/use-review-work"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import { LOGIN, PROMISES, type LoginState } from "@/lib/address"
import { counted, type Stage } from "@/lib/labels"
import { rowCleanTitle } from "@/lib/rows"
import type { VerdictStamp } from "@/lib/verdict-stamp"

type Props = {
  address: WorkspaceAddress
  work: ReviewWork
  inbox: Inbox
  searchRef: Ref<HTMLInputElement>
  /** A decision was made and the next one is there: it takes the focus. */
  onMovedOn: () => void
  /** What there is to say about the step, under its list. */
  children?: ReactNode
}

/**
 * Where the record is built, one decision at a time: the stages and their list on the left, what
 * is open from it on the desk beside it. A small screen opens the desk over the list instead.
 */
export function ReviewPage({ address, work, inbox, searchRef, onMovedOn, children }: Props) {
  const { ws, rows, items, toJudge, judging, current, currentItem, leaving } = work
  const isMobile = useIsMobile()
  const { pathname, search } = useLocation()
  const { reading, message } = inbox

  // what is on the desk by the time the server has answered
  const onDesk = useRef<string>(undefined)
  /** After a decision, the next one (or the one before, at the end) takes its place, unless the reviewer went on already. */
  const moveOn = (kind: Kind, ids: number[], decided: number, show: (id: number | null) => void, verdict: VerdictStamp | null) => {
    if (onDesk.current !== keyOf(kind, decided)) return
    const i = ids.indexOf(decided)
    const next = ids[i + 1] ?? ids[i - 1] ?? null
    if (next !== null) leaving.setStamp(verdict)
    else document.getElementById("main")?.focus({ preventScroll: true })
    show(next)
  }

  const documents = ws.data?.documents ?? {}
  const openRow = current ?? currentItem?.row
  // a message comes with its promise: nothing is replaced under the reviewer's eyes
  const promisesThere = !!ws.data && !ws.isPlaceholderData
  let desk = null
  let open: string | undefined
  if (reading) {
    if (message && promisesThere) {
      open = keyOf("message", message.id)
      desk = (
        <ReaderDesk
          message={message}
          row={ws.data.rows.find((r) => r.id === message.promise_id)}
          documents={documents}
          onDone={(verdict) => {
            inbox.markDealt(message.id)
            moveOn("message", inbox.messages.map((m) => m.id), message.id, address.openMessage, verdict)
          }}
        />
      )
    }
  } else if (judging && currentItem) {
    const id = currentItem.match.link.id!
    open = keyOf("match", id)
    desk = (
      <MatchDesk
        item={currentItem}
        documents={documents}
        onOpenMatch={address.openMatch}
        onDecided={(verdict) => {
          work.markJudged(id, currentItem.row)
          moveOn("match", items.filter((it) => it === currentItem || toJudge.includes(it)).map((it) => it.match.link.id!), id, address.openMatch, verdict)
        }}
      />
    )
  } else if (!judging && current && ws.data) {
    open = keyOf("entry", current.id)
    desk = (
      <RowDesk
        row={current}
        documents={documents}
        commitments={ws.data.commitments}
        position={`${rows.indexOf(current) + 1} of ${rows.length}`}
        searching={work.searching}
        onSearch={(row) => void work.startSearch([row])}
        onDecided={(verdict) => moveOn("entry", rows.map((r) => r.id), current.id, address.openRow, verdict)}
        onReview={address.reviewMatches}
      />
    )
  }

  useLayoutEffect(() => {
    onDesk.current = open
    // an answer that comes after the reviewer left moves nothing
    return () => {
      onDesk.current = undefined
    }
  }, [open])

  // nothing in the whole stage, rather than nothing a search or a filter leaves
  const waiting = work.listing || ws.isPlaceholderData || address.unplaced
  const empty = reading ? inbox.loaded && !inbox.count : !waiting && !work.nothingRead && !address.q && !address.kinds.length && !(judging ? items : rows).length
  // what this visit checked stays in the list, to be corrected
  const finished = judging && !waiting && !empty && !desk && !address.q && !address.kinds.length && !toJudge.length
  const notice = reading ? { title: "Nothing is waiting.", text: "Messages from readers land here." } : EMPTY[address.stage as Stage] ?? EMPTY.rejected
  const gone = () => {
    if (leaving.stamp === undefined) return
    leaving.setStamp(undefined)
    onMovedOn()
  }
  const pile = <DeskStack id={open} stamp={leaving.stamp ?? null} turn={leaving.skipped} hurried={leaving.hurried} onGone={gone} onCleared={leaving.clear}>{desk}</DeskStack>

  const says = <div className="flex shrink-0 flex-wrap items-center gap-x-5 px-3 text-sm text-muted-foreground empty:hidden">{children}</div>
  const back = <BackToList to={PROMISES} className="shrink-0 px-1" />
  const list = (
    <div className="flex min-h-0 min-w-0 flex-col gap-3 compact:flex-1">
      <div className="flex shrink-0 gap-2">
      <BackButton to={PROMISES} data-tour="views" />
      <ListSearch label={reading ? "Search messages" : "Search promises"} value={address.text} onChange={address.setText} inputRef={searchRef}>
        {reading
          ? <FilterPill label="Filter by message" noun="kinds" choices={inbox.kinds.map((k) => ({ ...k, icon: <k.icon aria-hidden="true" /> }))} picked={address.about} onPick={address.setAbout} />
          : <KindFilter counts={work.kindCounts} kinds={address.kinds} onKinds={address.setKinds} />}
      </ListSearch>
      </div>
      {reading
        ? <MessageList messages={inbox.messages} loading={!inbox.loaded || !promisesThere} rows={ws.data?.rows ?? []} cursor={message?.id ?? null} onOpen={leaving.past(address.openMessage)} />
        : <ReviewList address={address} work={work} />}
      {says}
    </div>
  )

  const refused = reading && inbox.refused
  const failed = (ws.isError && !ws.data) || (reading && inbox.failed)
  const retry = () => {
    if (ws.isError) void ws.refetch()
    if (inbox.failed) void inbox.refetch()
  }

  return (
    // its edges are those of the header
    <main id="main" tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip site-edges pt-2.5 pb-4.5 outline-none narrow:pb-2.5 compact:gap-3.5 compact:pt-1">
      {/* the marked step in the header says it for the eye */}
      <h1 className="sr-only">{reading ? "What readers sent us" : QUESTIONS[address.stage as Stage] ?? "All promises"}</h1>
      {(refused || failed || empty) && back}
      {refused ? (
        <Notice title="Log in to read this.">
          <Link to={LOGIN} state={{ to: `${pathname}${search}` } satisfies LoginState} className={buttonVariants({ size: "pill" })}>Log in</Link>
        </Notice>
      ) : failed ? (
        <div role="alert">
          <Notice title="We couldn’t load this.">
            <p>The server didn’t answer.</p>
            <Button size="pill" onClick={retry}><RotateCwIcon aria-hidden="true" />Try again</Button>
          </Notice>
        </div>
      ) : empty ? (
        <Notice title={notice.title}>
          <p>{notice.text}</p>
          {says}
          {!reading && work.hiddenHeadings > 0 && (
            <Button size="pill" variant="secondary" onClick={() => address.showHeadings(true)}>Show {counted(work.hiddenHeadings, "heading")}</Button>
          )}
        </Notice>
      ) : isMobile ? (
        <>
          {finished && <Notice title={notice.title} mood="glad"><p>{notice.text}</p></Notice>}
          {list}
          <Sheet open={!!desk} onOpenChange={(open) => !open && (reading ? address.openMessage(null) : judging ? address.openMatch(null) : address.openRow(null))}>
            <SheetContent initialFocus={() => document.querySelector<HTMLElement>("[data-detail-title]") ?? true} className="gap-0 bg-background text-base data-[side=right]:w-full data-[side=right]:sm:max-w-xl low:data-[side=right]:max-w-none!">
              <SheetHeader className="sr-only">
                <SheetTitle className="sr-only">{(reading ? message?.promise_title : openRow && rowCleanTitle(openRow)) ?? "Details"}</SheetTitle>
                <SheetDescription className="sr-only">Details of the selected promise</SheetDescription>
              </SheetHeader>
              <div className="relative min-h-0 flex-1 overflow-x-clip px-2 pt-[calc(0.5rem+env(safe-area-inset-top))]">{pile}</div>
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(17rem,22rem)_minmax(0,1fr)] gap-5">
          {list}
          <aside aria-label="Details" className="relative min-h-0 min-w-0">
            {finished ? <Notice title={notice.title} mood="glad"><p>{notice.text}</p></Notice> : pile}
          </aside>
        </div>
      )}
    </main>
  )
}

/** A match and an entry can have the same number. */
type Kind = "match" | "entry" | "message"
const keyOf = (kind: Kind, id: number) => `${kind} ${id}`

/** What a person answers in each stage. */
const QUESTIONS: Record<Stage, string> = {
  confirm: "Is this a promise?",
  search: "Look for what happened",
  review: "Does this source show it?",
  done: "Already decided",
  rejected: "Not promises",
}

const EMPTY: Record<Stage, { title: string; text: string }> = {
  confirm: { title: "Nothing to confirm.", text: "New promises from a strategy land here." },
  search: { title: "Nothing to look up.", text: "Confirmed promises land here." },
  review: { title: "That’s all of them.", text: "Nothing is waiting for you." },
  done: { title: "Nothing decided yet.", text: "Promises with judged sources land here." },
  rejected: { title: "Nothing here.", text: "Sentences that weren’t promises land here." },
}
