import { useLayoutEffect, useRef, type ReactNode, type Ref } from "react"
import { LockIcon, RotateCwIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { DeskStack } from "@/components/review/half"
import { FilterPill } from "@/components/filter-pill"
import { KindFilter } from "@/components/review/kind-filter"
import { ListSearch } from "@/components/review/list-search"
import { MatchDesk } from "@/components/review/match-desk"
import { MessageList } from "@/components/review/message-list"
import { ReaderDesk } from "@/components/review/reader-desk"
import { ReviewList } from "@/components/review/review-list"
import { RowDesk } from "@/components/review/row-desk"
import { StageTabs } from "@/components/review/stage-tabs"
import { Highlight } from "@/components/site/highlight"
import { Notice } from "@/components/site/notice"
import { InfoTip } from "@/components/tips"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useIsMobile } from "@/hooks/use-mobile"
import type { Inbox } from "@/hooks/use-inbox"
import type { ReviewWork } from "@/hooks/use-review-work"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import { useCanReview } from "@/lib/can-review"
import { counted, type Stage } from "@/lib/labels"
import { usePrefs } from "@/lib/prefs"
import { rowCleanTitle } from "@/lib/rows"
import { cn } from "@/lib/utils"
import type { VerdictStamp } from "@/lib/verdict-stamp"

type Props = {
  address: WorkspaceAddress
  work: ReviewWork
  inbox: Inbox
  searchRef: Ref<HTMLInputElement>
  /** A decision was made and the next one is there: it takes the focus. */
  onMovedOn: () => void
}

/**
 * Where the record is built, one decision at a time: the stages and their list on the left, what
 * is open from it on the desk beside it. A small screen opens the desk over the list instead.
 */
export function ReviewPage({ address, work, inbox, searchRef, onMovedOn }: Props) {
  const { ws, rows, items, toJudge, judging, current, currentItem, leaving } = work
  const isMobile = useIsMobile()
  const canReview = useCanReview()
  const { data: known, isLoading: asking } = useMeta()
  const { reviewKey } = usePrefs()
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
  const notice = reading ? { title: "Nothing is waiting.", text: "What readers send shows up here." } : EMPTY[address.stage as Stage] ?? EMPTY.rejected
  const gone = () => {
    if (leaving.stamp === undefined) return
    leaving.setStamp(undefined)
    onMovedOn()
  }
  const pile = <DeskStack id={open} stamp={leaving.stamp ?? null} turn={leaving.skipped} onGone={gone}>{desk}</DeskStack>

  const list = (
    <div className="flex min-h-0 min-w-0 flex-col gap-3 pt-1 compact:flex-1 compact:pt-0">
      <ListSearch label={reading ? "Search messages" : "Search promises"} value={address.text} onChange={address.setText} inputRef={searchRef}>
        {reading
          ? <FilterPill label="Filter by message" noun="kinds" choices={inbox.kinds.map((k) => ({ ...k, icon: <k.icon aria-hidden="true" /> }))} picked={address.about} onPick={address.setAbout} />
          : <KindFilter counts={work.kindCounts} kinds={address.kinds} onKinds={address.setKinds} />}
      </ListSearch>
      {reading
        ? <MessageList messages={inbox.messages} loading={!inbox.loaded || !promisesThere} rows={ws.data?.rows ?? []} cursor={message?.id ?? null} onOpen={leaving.past(address.openMessage)} />
        : <ReviewList address={address} work={work} />}
    </div>
  )

  const failed = (ws.isError && !ws.data) || (reading && inbox.failed)
  const retry = () => {
    if (ws.isError) void ws.refetch()
    if (inbox.failed) void inbox.refetch()
  }

  return (
    <main id="main" tabIndex={-1} className="flex min-h-0 min-w-0 flex-1 flex-col gap-11.5 overflow-x-clip px-4 pt-2 pb-4 outline-none compact:-mx-3.5 compact:gap-3.5 compact:px-3.5">
      <div className="flex flex-wrap items-end justify-between gap-x-4.5 gap-y-3 narrow:gap-x-3">
        <h1 className="narrow:grow narrow:basis-36 text-[clamp(1.875rem,3.2vw,2.75rem)] leading-none font-[660] tracking-[-0.06em]">{reading ? <>What readers <Highlight>sent us</Highlight></> : QUESTIONS[address.stage as Stage] ?? <>All <Highlight>promises</Highlight></>}</h1>
        {/* a visitor without a key most likely needs one: the note has its room before the server has said so */}
        {(known ? !canReview : asking && !reviewKey) ? (
          <Locked unseen={!known} label="Read-only: deciding needs a review key" about="Read-only">You can browse everything. If you have the key, add it in Settings.</Locked>
        ) : known?.sources_only && !reading && address.stage !== "review" && address.stage !== "done" && (
          <Locked label="Here you can only decide on sources" about="What this site can save">Promises are confirmed, and evidence is searched for, before the data is published. On this site you judge sources, correct them and mark promises as done.</Locked>
        )}
        {/* nothing is known of the stages until the rows are there: no zeros then */}
        {!(ws.isError && !ws.data) && <StageTabs stage={address.stage} counts={work.counts} inbox={inbox} onStage={address.setStage} />}
      </div>
      {reading && inbox.refused ? (
        <Notice title="This needs the review key." thing="mug" lost>
          <p>{reviewKey ? "The key in this browser doesn’t open what readers sent. Check it in Settings." : "Only reviewers see what readers sent. If you have the key, add it in Settings."}</p>
        </Notice>
      ) : failed ? (
        <div role="alert">
          <Notice title="We couldn’t load this." thing="mug" lost>
            <p>The server didn’t answer. Try again in a moment.</p>
            <Button size="pill" onClick={retry}><RotateCwIcon aria-hidden="true" />Try again</Button>
          </Notice>
        </div>
      ) : empty ? (
        <Notice title={notice.title} thing="mug">
          <p>{notice.text}</p>
          {!reading && work.hiddenHeadings > 0 && (
            <Button size="pill" variant="secondary" onClick={() => address.showHeadings(true)}>Show {counted(work.hiddenHeadings, "heading")}</Button>
          )}
        </Notice>
      ) : isMobile ? (
        <>
          {finished && <Notice title={notice.title} thing="mug"><p>{notice.text}</p></Notice>}
          {list}
          <Sheet open={!!desk} onOpenChange={(open) => !open && (reading ? address.openMessage(null) : judging ? address.openMatch(null) : address.openRow(null))}>
            <SheetContent initialFocus={() => document.querySelector<HTMLElement>("[data-detail-title]") ?? true} className="gap-0 bg-background text-base data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
              <SheetHeader className="h-13 shrink-0">
                <SheetTitle className="sr-only">{(reading ? message?.promise_title : openRow && rowCleanTitle(openRow)) ?? "Details"}</SheetTitle>
                <SheetDescription className="sr-only">Details of the selected promise</SheetDescription>
              </SheetHeader>
              <div className="relative min-h-0 flex-1 overflow-x-clip px-2">{pile}</div>
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)] gap-7">
          {list}
          <aside aria-label="Details" className="relative min-h-0 min-w-0">
            {finished ? <Notice title={notice.title} thing="mug"><p>{notice.text}</p></Notice> : pile}
          </aside>
        </div>
      )}
    </main>
  )
}

/** Says on a yellow label what can't be changed here, and why. Unseen, it only keeps its room. */
function Locked({ label, about, unseen = false, children }: { label: string; about: string; unseen?: boolean; children: ReactNode }) {
  return (
    <p role="note" inert={unseen} className={cn("light ml-auto flex h-10 items-center gap-2 rounded-full bg-(--amber-5) pr-1.5 pl-4 text-base font-[600] text-ink narrow:order-last narrow:ml-0", unseen && "invisible")}>
      <LockIcon className="size-4 shrink-0" strokeWidth={2.3} aria-hidden="true" />
      {label}
      <InfoTip about={about}>{children}</InfoTip>
    </p>
  )
}

/** A match and an entry can have the same number. */
type Kind = "match" | "entry" | "message"
const keyOf = (kind: Kind, id: number) => `${kind} ${id}`

/** What a person answers in each stage. */
const QUESTIONS: Record<Stage, ReactNode> = {
  confirm: <>Is this <Highlight>a promise?</Highlight></>,
  search: <>Look for <Highlight>what happened</Highlight></>,
  review: <>Does this source <Highlight>show it?</Highlight></>,
  done: <>Already <Highlight>decided</Highlight></>,
  rejected: <>Not <Highlight>promises</Highlight></>,
}

const EMPTY: Record<Stage, { title: string; text: string }> = {
  confirm: { title: "Nothing to confirm.", text: "New promises show up here when a strategy has been read." },
  search: { title: "Nothing to look up.", text: "Promises show up here once they are confirmed." },
  review: { title: "That’s all of them.", text: "Nothing is waiting for you." },
  done: { title: "Nothing decided yet.", text: "Promises end up here once their sources have been judged." },
  rejected: { title: "Nothing here.", text: "Sentences that turned out not to be promises end up here." },
}
