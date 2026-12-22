import { useEffect, useRef, useState } from "react"

import { useActiveJobs, useMeta } from "@/api/hooks"
import { ConfirmDialog } from "@/components/dialogs/confirm-dialog"
import { GlossaryDialog } from "@/components/dialogs/glossary-dialog"
import { IngestDialog } from "@/components/dialogs/ingest-dialog"
import { SettingsDialog } from "@/components/dialogs/settings-dialog"
import { ShortcutsDialog } from "@/components/dialogs/shortcuts-dialog"
import { Intro } from "@/components/intro"
import { Overview } from "@/components/overview"
import { NoPromise } from "@/components/promise/no-promise"
import { PromisePage } from "@/components/promise/promise-page"
import { ReviewPage } from "@/components/review/review-page"
import { AppHeader } from "@/components/shell/app-header"
import { SearchBox } from "@/components/shell/search-box"
import { Tour } from "@/components/tour"
import { useFocusMoves } from "@/hooks/use-focus-moves"
import { useReviewShortcuts } from "@/hooks/use-review-shortcuts"
import { useReviewWork } from "@/hooks/use-review-work"
import { useWorkspaceAddress } from "@/hooks/use-workspace-address"
import { useCanReview } from "@/lib/can-review"
import { introSeen } from "@/lib/intro"
import { STAGE_INFO, type Stage } from "@/lib/labels"
import { confirmed, rowCleanTitle } from "@/lib/rows"

type OpenDialog = "settings" | "ingest" | "glossary" | "shortcuts" | "intro" | null

/**
 * The site: every promise and what the record says about it, one promise on a page of its own
 * (what a link points at), or the review where that record is built.
 */
export function WorkspacePage() {
  const address = useWorkspaceAddress()
  const { view, stage, rowId, matchId } = address
  const work = useReviewWork(address)
  const { ws, rows, items, judging, current, currentItem, bulk } = work
  const canReview = useCanReview()

  // only what a person confirmed has a page of its own; any of its mentions leads to it
  const published = view === "commitment" ? ws.data?.rows.find((r) => r.commitments.length > 0 && confirmed(r) && r.group.some((m) => m.id === rowId)) : undefined
  const publishedTitle = published && rowCleanTitle(published, confirmed(published))

  const [dialog, setDialog] = useState<OpenDialog>(
    // someone sent a link to one promise came to read it, not to be shown around
    () => (introSeen() || view === "commitment" ? null : "intro"),
  )
  const dialogProps = (name: OpenDialog) => ({ open: dialog === name, onOpenChange: (open: boolean) => setDialog(open ? name : null) })
  const [touring, setTouring] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  // the tab, the history and a screen reader tell the pages apart by their title
  const deployment = useMeta().data?.deployment
  useEffect(() => {
    const place =
      view === "overview" ? "Promises"
      : view === "commitment" ? publishedTitle ?? "Promise"
      : `${STAGE_INFO[stage as Stage]?.label ?? "All promises"} · Review`
    document.title = [place, deployment, "Paper Trail"].filter(Boolean).join(" · ")
  }, [view, stage, deployment, publishedTitle])

  const focusNextDetail = useFocusMoves({
    arrivingRef: address.arrivingRef, view, publishedTitle,
    detailId: judging ? currentItem?.match.link.id : current?.id,
  })

  // while judging, j and k walk the matches
  useReviewShortcuts({
    inReview: view === "review",
    ids: judging ? items.map((it) => it.match.link.id!) : rows.map((r) => r.id),
    openId: judging ? matchId : rowId,
    onOpen: judging ? address.openMatch : address.openRow,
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
    : searches > 0 ? `Finding evidence (${searches} ${searches === 1 ? "job" : "jobs"})` : null

  return (
    <div className="flex h-svh flex-col gap-3 p-3 compact:h-auto compact:min-h-svh compact:gap-2 compact:p-2 print:block print:h-auto print:p-0">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-popover focus:px-3 focus:py-2">
        Skip to main content
      </a>
      <AppHeader
        view={view}
        onView={(v) => (view === "commitment" ? address.leaveCommitment(v) : address.goTo(v))}
        search={view === "review" && <SearchBox value={address.text} onChange={address.setText} inputRef={searchRef} />}
        progress={progress}
        ingesting={ingestJobs.length > 0}
        onIngest={() => setDialog("ingest")}
        onIntro={() => setDialog("intro")}
        onTour={() => setTouring(true)}
        onGlossary={() => setDialog("glossary")}
        onShortcuts={() => setDialog("shortcuts")}
        onSettings={() => setDialog("settings")}
      />

      {view === "review" ? (
        <ReviewPage address={address} work={work} onMovingOn={focusNextDetail} />
      ) : (
        // keyed: another page starts at its top
        <main key={view} id="main" tabIndex={-1} className="pane @container flex-1 rounded-2xl outline-none">
          {view === "overview" ? (
            <Overview onOpen={address.openCommitment} onReview={address.startReview} />
          ) : published ? (
            <PromisePage
              row={published}
              documents={ws.data!.documents}
              onOverview={() => address.leaveCommitment("overview")}
              onReview={() => address.openInReview(published)}
            />
          ) : (
            <NoPromise error={ws.error} loading={!ws.data || ws.isPlaceholderData} onOverview={() => address.leaveCommitment("overview")} />
          )}
        </main>
      )}

      <ConfirmDialog question={bulk.question} onClose={bulk.closeQuestion} />
      <SettingsDialog {...dialogProps("settings")} />
      <IngestDialog {...dialogProps("ingest")} />
      <ShortcutsDialog {...dialogProps("shortcuts")} />
      <GlossaryDialog {...dialogProps("glossary")} />
      <Intro {...dialogProps("intro")} onTour={() => setTouring(true)} />
      {/* the tour switches views itself, and keeps focus in its card while it does */}
      {touring && <Tour view={view} onView={(v) => address.goTo(v, undefined, false)} onClose={() => setTouring(false)} />}
    </div>
  )
}
