import { useEffect, useRef, useState } from "react"
import { MotionConfig } from "motion/react"
import { flushSync } from "react-dom"

import { useActiveJobs, useMeta } from "@/api/hooks"
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog"
import { GlossaryDialog } from "@/components/dialogs/glossary-dialog"
import { IngestDialog } from "@/components/dialogs/ingest-dialog"
import { SettingsDialog } from "@/components/dialogs/settings-dialog"
import { ShortcutsDialog } from "@/components/dialogs/shortcuts-dialog"
import { Intro } from "@/components/intro"
import { ReviewPage } from "@/components/review/review-page"
import { AppHeader } from "@/components/shell/app-header"
import { JobsWatcher } from "@/components/shell/jobs-watcher"
import { SearchBox } from "@/components/shell/search-box"
import { SkipLink } from "@/components/skip-link"
import { Tour } from "@/components/tour"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useReviewShortcuts } from "@/hooks/use-review-shortcuts"
import { useReviewWork } from "@/hooks/use-review-work"
import { useWorkspaceAddress } from "@/hooks/use-workspace-address"
import { usePrefs } from "@/lib/prefs"
import { useCanReview } from "@/lib/can-review"
import { introSeen } from "@/lib/intro"
import { STAGE_INFO, counted, type Stage } from "@/lib/labels"

type OpenDialog = "settings" | "ingest" | "glossary" | "shortcuts" | "intro" | null

/** The control that made a decision goes away with it: a keyboard or screen reader user goes on from what comes next. */
const focusNextDetail = () => (document.querySelector<HTMLElement>("[data-detail-title]") ?? document.getElementById("main"))?.focus({ preventScroll: true })

/** The review, where the record is built: the list, what is open beside it, and the tools around them. */
export function WorkspacePage() {
  const { moves } = usePrefs()
  const address = useWorkspaceAddress()
  const { stage, rowId, matchId } = address
  const work = useReviewWork(address)
  const { rows, items, judging, current, bulk } = work
  const canReview = useCanReview()

  const [dialog, setDialog] = useState<OpenDialog>(() => (introSeen() ? null : "intro"))
  const dialogProps = (name: OpenDialog) => ({ open: dialog === name, onOpenChange: (open: boolean) => setDialog(open ? name : null) })
  const [touring, setTouring] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  // the tab, the history and a screen reader tell the pages apart by their title
  const deployment = useMeta().data?.deployment
  useEffect(() => {
    const place = STAGE_INFO[stage as Stage]?.label ?? "All promises"
    document.title = [place, "Review", deployment, "Paper Trail"].filter(Boolean).join(" · ")
  }, [stage, deployment])

  const open = judging ? address.openMatch : address.openRow
  /** A step while the last decision is still leaving shows what comes next, so nothing is passed unseen. */
  const step = (id: number) => {
    if (!work.leaving.stamp) return open(id)
    flushSync(work.leaving.skip)
    focusNextDetail()
  }

  // while judging, j and k walk the matches
  useReviewShortcuts({
    ids: judging ? items.map((it) => it.match.link.id!) : rows.map((r) => r.id),
    openId: judging ? matchId : rowId,
    onOpen: step,
    onHelp: () => setDialog("shortcuts"),
    onSearchBox: () => searchRef.current?.focus(),
    onSelect: current && !judging ? () => bulk.selectMany([current.id], !bulk.selected.has(current.id)) : undefined,
    onFindEvidence:
      current && !judging && canReview && current.stage === "search" && !work.searching
        ? () => void work.startSearch([current])
        : undefined,
  })

  const ingestJobs = useActiveJobs("ingest").data ?? []
  const searches = work.searchJobs.length
  const progress = ingestJobs[0]
    ? ingestJobs[0].progress || "Reading strategy…"
    : searches > 0 ? `Finding evidence (${counted(searches, "job")})` : null

  return (
    <MotionConfig reducedMotion={moves ? "never" : "always"}>
      <TooltipProvider>
        <div className="mx-auto flex h-svh max-w-[97.5rem] flex-col gap-3 px-3 pb-1 compact:h-auto compact:min-h-svh compact:gap-2 compact:px-3.5 compact:pb-2 print:block print:h-auto print:p-0">
          <SkipLink href="#main" />
          <AppHeader
            search={<SearchBox value={address.text} onChange={address.setText} inputRef={searchRef} />}
            progress={progress}
            ingesting={ingestJobs.length > 0}
            onIngest={() => setDialog("ingest")}
            onIntro={() => setDialog("intro")}
            onTour={() => setTouring(true)}
            onGlossary={() => setDialog("glossary")}
            onShortcuts={() => setDialog("shortcuts")}
            onSettings={() => setDialog("settings")}
          />

          <ReviewPage address={address} work={work} onMovedOn={focusNextDetail} />

          <ConfirmDialog question={bulk.question} onClose={bulk.closeQuestion} />
          <SettingsDialog {...dialogProps("settings")} />
          <IngestDialog {...dialogProps("ingest")} />
          <ShortcutsDialog {...dialogProps("shortcuts")} />
          <GlossaryDialog {...dialogProps("glossary")} />
          <Intro {...dialogProps("intro")} onTour={() => setTouring(true)} />
          {touring && <Tour onClose={() => setTouring(false)} />}
          <JobsWatcher />
          <Toaster position="top-center" />
        </div>
      </TooltipProvider>
    </MotionConfig>
  )
}
