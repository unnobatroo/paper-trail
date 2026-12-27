import { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { Loader2Icon } from "lucide-react"
import { useNavigate, useNavigationType } from "react-router"

import { useActiveJobs, useMeta } from "@/api/hooks"
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog"
import { Glossary } from "@/components/shell/glossary"
import { Ingest } from "@/components/shell/ingest"
import { Shortcuts } from "@/components/shell/shortcuts"
import { Intro } from "@/components/intro"
import { ReadOnly } from "@/components/review/read-only"
import { ReviewPage } from "@/components/review/review-page"
import { StageTabs } from "@/components/review/stage-tabs"
import { AppHeader } from "@/components/shell/app-header"
import { JobsWatcher } from "@/components/shell/jobs-watcher"
import { SkipLink } from "@/components/skip-link"
import { Tour } from "@/components/tour"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useInbox } from "@/hooks/use-inbox"
import { useReviewShortcuts } from "@/hooks/use-review-shortcuts"
import { useReviewWork } from "@/hooks/use-review-work"
import { useShortcut } from "@/hooks/use-shortcut"
import { useWorkspaceAddress } from "@/hooks/use-workspace-address"
import { PROMISES } from "@/lib/address"
import { useCanChangePromises } from "@/lib/can-review"
import { introSeen } from "@/lib/intro"
import { STAGE_INFO, counted, type Stage } from "@/lib/labels"
import { SiteNavigation } from "@/lib/site-navigation"

type OpenDialog = "ingest" | "glossary" | "shortcuts" | "intro" | null

/** The control that made a decision goes away with it: a keyboard or screen reader user goes on from what comes next. */
const focusNextDetail = () => (document.querySelector<HTMLElement>("[data-detail-title]") ?? document.getElementById("main"))?.focus({ preventScroll: true })

/** The review, where the record is built: the list, what is open beside it, and the tools around them. */
export function WorkspacePage() {
  const navigate = useNavigate()
  const address = useWorkspaceAddress()
  const { stage, rowId, matchId } = address
  const work = useReviewWork(address)
  const { rows, items, judging, current, bulk } = work
  const inbox = useInbox(address)
  const canSearch = useCanChangePromises()

  const [dialog, setDialog] = useState<OpenDialog>(() => (introSeen() ? null : "intro"))
  const dialogProps = (name: OpenDialog) => ({
    open: dialog === name,
    onOpenChange: (open: boolean, by?: { reason: string; event: Event }) => {
      // the button it hangs from closes it itself: closed here first, that click would open it again
      if (by?.reason === "outside-press" && (by.event.target as Element).closest(`[data-help=${name}]`)) return
      setDialog(open ? name : null)
    },
  })
  const [touring, setTouring] = useState(false)
  // whoever came from another page of the site starts at the top; on a first visit the welcome has the focus
  const arrivedBy = useRef(useNavigationType())
  useEffect(() => {
    if (arrivedBy.current === "POP") return
    window.scrollTo(0, 0)
    if (introSeen()) document.getElementById("main")?.focus({ preventScroll: true })
  }, [])
  const searchRef = useRef<HTMLInputElement>(null)

  // the tab, the history and a screen reader tell the pages apart by their title
  const deployment = useMeta().data?.deployment
  useEffect(() => {
    const place = inbox.reading ? "From readers" : STAGE_INFO[stage as Stage]?.label ?? "All promises"
    document.title = [place, "Review", deployment, "Paper Trail"].filter(Boolean).join(" · ")
  }, [stage, inbox.reading, deployment])

  // what the list holds, for j and k to walk
  const listed = inbox.reading
    ? { ids: inbox.messages.map((m) => m.id), openId: inbox.message?.id ?? null, open: address.openMessage }
    : judging
      ? { ids: items.map((it) => it.match.link.id!), openId: matchId, open: address.openMatch }
      : { ids: rows.map((r) => r.id), openId: rowId, open: address.openRow }
  const { stamp, skip } = work.leaving
  const focusedBefore = useRef<Element>(null)
  useEffect(() => {
    if (stamp !== undefined) focusedBefore.current = document.activeElement
  }, [stamp])
  /** Whoever went to the search or another control since they decided stays there. */
  const moveOn = useCallback(() => {
    const at = document.activeElement
    if (at === focusedBefore.current || at?.matches("body, main")) focusNextDetail()
  }, [])
  const goOn = useCallback(() => {
    flushSync(skip)
    moveOn()
  }, [skip, moveOn])
  // whoever knows what they decided doesn't wait for the stamp: a click or a deciding key brings the next one, and decides nothing yet
  useShortcut("c,r,1,2,3,4,5", goOn, !!stamp)
  useEffect(() => {
    if (!stamp) return
    window.addEventListener("click", goOn)
    return () => window.removeEventListener("click", goOn)
  }, [stamp, goOn])
  /** A step while the last decision is still leaving shows what comes next, so nothing is passed unseen. */
  const step = (id: number) => {
    if (stamp) goOn()
    else listed.open(id)
  }

  useReviewShortcuts({
    ids: listed.ids,
    openId: listed.openId,
    onOpen: step,
    onHelp: () => setDialog("shortcuts"),
    onSearchBox: () => searchRef.current?.focus(),
    onSelect: current && work.selectable ? () => bulk.selectMany([current.id], !bulk.selected.has(current.id)) : undefined,
    onFindEvidence:
      current && !judging && canSearch && current.stage === "search" && !work.searching
        ? () => void work.startSearch([current])
        : undefined,
  })

  const ingestJobs = useActiveJobs("ingest").data ?? []
  const searches = work.searchJobs.length
  const progress = ingestJobs[0]
    ? ingestJobs[0].progress || "Reading strategy…"
    : searches > 0 ? `Finding evidence (${counted(searches, "job")})` : null

  return (
    <SiteNavigation value={(to) => void navigate(to)}>
    <TooltipProvider>
      <div className="flex h-svh flex-col gap-3 compact:h-auto compact:min-h-svh compact:gap-2 print:block print:h-auto">
        <SkipLink href="#main" />
        <AppHeader
          ingesting={ingestJobs.length > 0}
          // nothing is known of the stages until the rows are there: no zeros that turn into numbers and push the rest
          steps={work.ws.data && <StageTabs stage={stage} counts={work.counts} inbox={inbox} onStage={(to) => to === "all" ? void navigate(PROMISES) : address.setStage(to)} />}
          onIngest={() => setDialog("ingest")}
          onTour={() => setTouring(true)}
          card={dialog}
          onCard={(card) => setDialog(dialog === card ? null : card)}
        />

        <div className="flex min-h-0 w-full flex-1 flex-col print:block">
          <ReviewPage address={address} work={work} inbox={inbox} searchRef={searchRef} onMovedOn={moveOn}>
            {progress && <p role="status" className="flex items-center gap-1.5 text-info"><Loader2Icon className="size-3.5 shrink-0 animate-spin" aria-hidden="true" />{progress}</p>}
            <ReadOnly stage={stage} />
          </ReviewPage>
        </div>

        <ConfirmDialog question={bulk.question} onClose={bulk.closeQuestion} />
        <Ingest {...dialogProps("ingest")} />
        <Shortcuts {...dialogProps("shortcuts")} />
        <Glossary {...dialogProps("glossary")} />
        <Intro {...dialogProps("intro")} onTour={() => setTouring(true)} />
        {touring && <Tour onClose={() => setTouring(false)} />}
        <JobsWatcher />
        <Toaster position="top-center" />
      </div>
    </TooltipProvider>
    </SiteNavigation>
  )
}
