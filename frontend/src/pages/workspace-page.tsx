import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { SearchIcon } from "lucide-react"
import { toast } from "sonner"

import type { WorkspaceRow } from "@/api/client"
import { useActiveJobs, useMeta, usePrefetchSourcePages, useReviewActions, useWorkspace } from "@/api/hooks"
import { AppHeader } from "@/components/app-header"
import { BulkActions } from "@/components/bulk-actions"
import { DetailPane } from "@/components/detail-pane"
import { CommitmentPage } from "@/components/commitment-page"
import { ConfirmDialog, GlossaryDialog, IngestDialog, SettingsDialog, ShortcutsDialog } from "@/components/dialogs"
import { Intro } from "@/components/intro"
import { Overview } from "@/components/overview"
import { Tour } from "@/components/tour"
import { KindFilter } from "@/components/kind-filter"
import { Ledger } from "@/components/ledger"
import { MatchCompare } from "@/components/match-compare"
import { ReviewQueue, reviewItems } from "@/components/review-queue"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useBulkActions } from "@/hooks/use-bulk-actions"
import { useFocusMoves } from "@/hooks/use-focus-moves"
import { useIsMobile } from "@/hooks/use-mobile"
import { useReviewShortcuts } from "@/hooks/use-review-shortcuts"
import { useWorkspaceAddress } from "@/hooks/use-workspace-address"
import { useCanReview } from "@/lib/can-review"
import { STAGE_INFO, type Stage } from "@/lib/labels"
import { confirmed, inStrategyOrder, rowCleanTitle, shown } from "@/lib/rows"
import { introSeen } from "@/lib/intro"

/**
 * The page: Overview (what the public record says about the strategy), one commitment on its own
 * (what a link points at), or Review (where that record is built: stages along the top, the
 * commitments in the middle, the detail beside them).
 */
export function WorkspacePage() {
  const address = useWorkspaceAddress()
  const { view, stage, unplaced, kind, q, headings, rowId, matchId, setStage, openRow, openMatch, goTo } = address

  // The server filters by stage and search; the kind filter is applied here, so the kind
  // counts stay whole while one kind is selected. A commitment's own page finds its row whatever
  // the review was last filtered to.
  const ws = useWorkspace(view === "commitment" ? { stage: "all", type: "all", q: "", headings: false } : { stage, type: "all", q, headings })
  // In the order of the strategy: by the row's first page (the one its folio starts with), then as listed.
  const stageRows: WorkspaceRow[] = useMemo(
    () => inStrategyOrder(ws.data?.rows ?? []),
    [ws.data],
  )
  const kindCounts = useMemo(() => {
    const n: Record<string, number> = {}
    for (const r of stageRows) n[r.kind] = (n[r.kind] ?? 0) + 1
    return n
  }, [stageRows])
  const rows = useMemo(() => (kind === "all" ? stageRows : stageRows.filter((r) => r.kind === kind)), [stageRows, kind])
  const stageCounts = ws.data?.stage_counts
  const counts = stageCounts ?? {}
  const hiddenByKind = ws.data?.hidden_headings ?? {}
  const hiddenHeadings = kind === "all" ? Object.values(hiddenByKind).reduce((n, c) => n + c, 0) : (hiddenByKind[kind] ?? 0)
  const current = rows.find((r) => r.id === rowId) ?? null
  // only what a person confirmed has a page of its own; any of its mentions leads to it
  const published = view === "commitment" ? ws.data?.rows.find((r) => r.commitments.length > 0 && confirmed(r) && r.group.some((m) => m.id === rowId)) : undefined
  // To review works match by match, not row by row
  const reviewing = stage === "review"
  const items = useMemo(() => (reviewing ? reviewItems(rows) : []), [reviewing, rows])
  const currentItem = items.find((it) => it.match.link.id === matchId) ?? null
  // the next two mentions to confirm, so their marked pages are ready when the reviewer gets there
  const upcoming = useMemo(() => {
    const i = current ? rows.indexOf(current) : -1
    return rows.slice(i + 1, i + 3).filter((r) => r.stage === "confirm").map((r) => shown(r).id!)
  }, [rows, current])

  const { findEvidence } = useReviewActions()
  const ingestJobs = useActiveJobs("ingest").data ?? []
  const searchJobs = useActiveJobs("find_evidence").data ?? []
  const searching = searchJobs.length > 0
  const searchingIds = useMemo(
    () => new Set(searchJobs.map((j) => Number((j.payload as { commitment_id?: number }).commitment_id))),
    [searchJobs],
  )

  const bulk = useBulkActions(rows)
  const [dialog, setDialog] = useState<"settings" | "ingest" | "glossary" | "shortcuts" | "intro" | null>(
    // someone sent a link to one commitment came to read it, not to be shown around
    () => (introSeen() || view === "commitment" ? null : "intro"),
  )
  const [touring, setTouring] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const isMobile = useIsMobile()
  // a phone pays for its data: it only fetches what is opened
  usePrefetchSourcePages(isMobile ? [] : upcoming)
  const canReview = useCanReview()

  useEffect(() => {
    if (!unplaced || !stageCounts) return
    // in the order a commitment travels
    setStage((["confirm", "search", "review"] as const).find((s) => (stageCounts[s] ?? 0) > 0) ?? "done")
  }, [unplaced, stageCounts, setStage])

  // the tab, the history and a screen reader tell the pages apart by their title
  const deployment = useMeta().data?.deployment
  const publishedTitle = published && rowCleanTitle(published, confirmed(published))
  useEffect(() => {
    const place =
      view === "overview" ? "Overview"
      : view === "commitment" ? publishedTitle ?? "Commitment"
      : `${STAGE_INFO[stage as Stage]?.label ?? "All commitments"} · Review`
    document.title = [place, deployment, "Paper Trail"].filter(Boolean).join(" · ")
  }, [view, stage, deployment, publishedTitle])

  const detailId = reviewing ? currentItem?.match.link.id : current?.id
  const focusNextDetail = useFocusMoves({ arrivingRef: address.arrivingRef, view, publishedTitle, detailId })
  /** After a decision on a row, the next one (or the one before, at the end) takes its place. */
  const moveOnFrom = (id: number) => {
    const i = rows.findIndex((r) => r.id === id)
    focusNextDetail()
    openRow((rows[i + 1] ?? rows[i - 1])?.id ?? null)
  }
  const moveOnFromMatch = (id: number) => {
    const i = items.findIndex((it) => it.match.link.id === id)
    focusNextDetail()
    openMatch((items[i + 1] ?? items[i - 1])?.match.link.id ?? null)
  }

  /** One search after another; the first failure stops the rest. */
  const startSearch = useCallback(
    async (ids: number[]) => {
      for (const id of ids) {
        try {
          await findEvidence.mutateAsync(id)
        } catch (e) {
          toast.error(`Could not start search: ${(e as Error).message}`)
          return false
        }
      }
      return true
    },
    [findEvidence],
  )

  // A wide screen always has something in the detail pane: the first row, until one is picked.
  useEffect(() => {
    // placeholder rows are the previous stage's: picking one would replace the row asked for
    if (isMobile || !ws.data || ws.isPlaceholderData || view !== "review") return
    if (reviewing) {
      if (!currentItem && items.length) openMatch(items[0].match.link.id!)
    } else if (!current && rows.length) openRow(rows[0].id)
  }, [isMobile, ws.data, ws.isPlaceholderData, view, reviewing, currentItem, items, openMatch, current, rows, openRow])

  // in To review j and k walk the matches
  useReviewShortcuts({
    inReview: view === "review",
    ids: reviewing ? items.map((it) => it.match.link.id!) : rows.map((r) => r.id),
    openId: reviewing ? matchId : rowId,
    onOpen: reviewing ? openMatch : openRow,
    onHelp: () => setDialog("shortcuts"),
    onSearchBox: () => searchRef.current?.focus(),
    onSelect: current && !reviewing ? () => bulk.selectMany([current.id], !bulk.selected.has(current.id)) : undefined,
    onFindEvidence:
      current && !reviewing && canReview && current.stage === "search" && !searching
        ? () => void startSearch(current.commitments.map((m) => m.id!))
        : undefined,
  })

  const progress = ingestJobs[0]
    ? ingestJobs[0].progress || "Reading strategy…"
    : searching
      ? `Finding evidence (${searchJobs.length} ${searchJobs.length === 1 ? "job" : "jobs"})`
      : null

  const listed = reviewing ? items.length : rows.length
  const table = (
    <div className="@container flex flex-col">
      {/* a search or a filter changes the list without moving focus: say what it left */}
      <p role="status" className="sr-only">
        {ws.data && !ws.isPlaceholderData && `${listed} ${reviewing ? (listed === 1 ? "match" : "matches") : listed === 1 ? "commitment" : "commitments"} listed`}
      </p>
      <KindFilter counts={kindCounts} kind={kind} onKind={address.setKind}>
        {bulk.selected.size > 0 && (
          <BulkActions bulk={bulk} onFindEvidence={async () => { if (await startSearch(bulk.searchIds)) bulk.clear() }} />
        )}
        {bulk.selected.size === 0 && stage === "search" && rows.length > 0 && (
          <Button size="sm" className="@max-xs:px-2 @max-xs:[&_svg]:hidden" disabled={!canReview || searching} onClick={() => void startSearch(rows.flatMap((r) => r.commitments.map((m) => m.id!)))}>
            <SearchIcon data-icon="inline-start" />
            <span>Find evidence <span className="@max-sm:sr-only">for all </span>{rows.length}</span>
          </Button>
        )}
        {bulk.selected.size === 0 && hiddenHeadings > 0 && (
          <Button size="sm" variant="ghost" onClick={() => address.showHeadings(true)}>
            Show {hiddenHeadings} {hiddenHeadings === 1 ? "heading" : "headings"}
          </Button>
        )}
        {bulk.selected.size === 0 && headings && (
          <Button size="sm" variant="ghost" onClick={() => address.showHeadings(false)}>
            Hide headings
          </Button>
        )}
      </KindFilter>

      {ws.isError ? (
        <Card className="m-5"><p role="alert" className="text-destructive">Could not load the workspace: {(ws.error as Error).message}</p></Card>
      ) : !ws.data || unplaced ? (
        <Card className="m-5"><p className="text-muted-foreground" role="status">Loading…</p></Card>
      ) : (counts.confirm ?? 0) + (counts.search ?? 0) + (counts.review ?? 0) + (counts.done ?? 0) + (counts.rejected ?? 0) === 0 ? (
        <Card className="m-5 items-center gap-2 text-center">
          <p className="type-title">Nothing extracted yet</p>
          <p className="text-muted-foreground">Use Ingest at the top to read a strategy PDF.</p>
        </Card>
      ) : (
        reviewing ? (
          <ReviewQueue items={items} cursor={matchId} onOpen={openMatch} />
        ) : (
        <Ledger
          rows={rows}
          filtered={q !== "" || kind !== "all"}
          showStage={stage === "all" || stage === "rejected"}
          cursor={rowId}
          selected={bulk.selected}
          onOpen={openRow}
          onSelectMany={bulk.selectMany}
          onSearch={(r) => void startSearch(r.commitments.map((m) => m.id!))}
          searchDisabled={!canReview || searching}
          searching={searchingIds}
        />
        )
      )}
    </div>
  )

  const detail = reviewing ? (
    currentItem && (
      <MatchCompare key={currentItem.match.link.id} item={currentItem} onDecided={() => moveOnFromMatch(currentItem.match.link.id!)} />
    )
  ) : current && ws.data && (
    <DetailPane
      key={current.id}
      row={current}
      documents={ws.data.documents}
      commitments={ws.data.commitments}
      searching={searching}
      onSearch={(ids) => void startSearch(ids)}
      onDecided={() => moveOnFrom(current.id)}
      onReview={address.reviewMatches}
    />
  )

  return (
    <div className="flex h-svh flex-col gap-2 p-2 md:gap-3 md:p-3 compact:h-auto compact:min-h-svh print:block print:h-auto print:p-0">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-background focus:px-3 focus:py-2 focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <AppHeader
        view={view}
        onView={(v) => (view === "commitment" ? address.leaveCommitment(v) : goTo(v))}
        stage={stage}
        counts={counts}
        onStage={setStage}
        q={address.text}
        onQ={address.setText}
        searchRef={searchRef}
        progress={progress}
        ingesting={ingestJobs.length > 0}
        onIngest={() => setDialog("ingest")}
        onIntro={() => setDialog("intro")}
        onTour={() => setTouring(true)}
        onGlossary={() => setDialog("glossary")}
        onShortcuts={() => setDialog("shortcuts")}
        onSettings={() => setDialog("settings")}
      />
      {view === "overview" ? (
        <main key="overview" id="main" tabIndex={-1} className="layer-panel min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] outline-none motion-safe:scroll-smooth compact:overflow-visible compact:backdrop-blur-none print:overflow-visible print:border-0 print:shadow-none">
          <Overview
            onOpen={address.openCommitment}
            onReview={address.startReview}
          />
        </main>
      ) : view === "commitment" ? (
        <main key="commitment" id="main" tabIndex={-1} className="layer-panel min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] outline-none compact:overflow-visible compact:backdrop-blur-none print:overflow-visible print:border-0 print:shadow-none">
          {published ? (
            <CommitmentPage
              row={published}
              documents={ws.data!.documents}
              onOverview={() => address.leaveCommitment("overview")}
              onReview={() => address.openInReview(published)}
            />
          ) : ws.isError ? (
            <Card className="m-5"><p role="alert" className="text-destructive">Could not load the commitment: {(ws.error as Error).message}</p></Card>
          ) : !ws.data || ws.isPlaceholderData ? (
            <Card className="m-5"><p role="status" className="text-muted-foreground">Loading…</p></Card>
          ) : (
            <Card className="m-5 items-start gap-3">
              <h2 className="type-title">No confirmed commitment here</h2>
              <p className="type-secondary max-w-prose">Nobody has confirmed this promise, or it was rejected since the link was made.</p>
              <Button onClick={() => address.leaveCommitment("overview")}>See all commitments</Button>
            </Card>
          )}
        </main>
      ) : isMobile ? (
        <>
          <main key={stage} id="main" tabIndex={-1} data-tour="list" className="layer-panel flex-1 outline-none backdrop-blur-none">{table}</main>
          <Sheet open={!!detail} onOpenChange={(o) => !o && (reviewing ? openMatch(null) : openRow(null))}>
            <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
              <SheetHeader>
                <SheetTitle className="sr-only">{current ? rowCleanTitle(current) : "Details"}</SheetTitle>
                <SheetDescription className="sr-only">Details of the selected commitment</SheetDescription>
              </SheetHeader>
              <div key={detailId} className="scroll-fade-t min-h-0 flex-1 scroll-pb-20 overflow-y-auto [--scroll-fade-size:1.25rem]">{detail}</div>
            </SheetContent>
          </Sheet>
        </>
      ) : (
        <>
          <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
            <ResizablePanel defaultSize="55%" minSize="30%">
              <main key={stage} id="main" tabIndex={-1} data-tour="list" className="layer-panel h-full scroll-pt-9 overflow-y-auto [scrollbar-gutter:stable] outline-none">{table}</main>
            </ResizablePanel>
            <ResizableHandle className="mx-1 w-2 rounded-full bg-transparent transition-colors hover:bg-foreground/10 focus-visible:bg-foreground/10" />
            <ResizablePanel defaultSize="45%" minSize="28%">
              <aside aria-label="Details" className="layer-panel h-full overflow-hidden">
                {/* keyed: what comes next starts at its top, not where the last one was left. the fade
                    keeps a line from being cut in half at the panel's edge, the padding what has focus
                    out from under a match's decision bar */}
                <div key={detailId} className="scroll-fade-t h-full scroll-pb-20 overflow-y-auto [--scroll-fade-size:1.25rem] [scrollbar-gutter:stable]">
                  {/* a list with something in it opens its first item by itself */}
                  {detail || (ws.data && listed === 0 && <Card className="m-5"><p className="type-secondary">Nothing to open.</p></Card>)}
                </div>
              </aside>
            </ResizablePanel>
          </ResizablePanelGroup>
        </>
      )}

      <ConfirmDialog question={bulk.question} onClose={bulk.closeQuestion} />
      <SettingsDialog open={dialog === "settings"} onOpenChange={(o) => setDialog(o ? "settings" : null)} />
      <IngestDialog open={dialog === "ingest"} onOpenChange={(o) => setDialog(o ? "ingest" : null)} />
      <ShortcutsDialog open={dialog === "shortcuts"} onOpenChange={(o) => setDialog(o ? "shortcuts" : null)} />
      <GlossaryDialog open={dialog === "glossary"} onOpenChange={(o) => setDialog(o ? "glossary" : null)} />
      <Intro open={dialog === "intro"} onOpenChange={(o) => setDialog(o ? "intro" : null)} onTour={() => setTouring(true)} />
      {/* the tour switches views itself, and keeps focus in its card while it does */}
      {touring && <Tour view={view} onView={(v) => goTo(v, undefined, false)} onClose={() => setTouring(false)} />}
    </div>
  )
}
