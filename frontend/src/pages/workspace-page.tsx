import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { CheckIcon, SearchIcon, XIcon } from "lucide-react"
import { useSearchParams } from "react-router"
import { toast } from "sonner"

import type { WorkspaceRow } from "@/api/client"
import { useActiveJobs, useMeta, usePrefetchSourcePages, useReviewActions, useWorkspace } from "@/api/hooks"
import { AppHeader, type View } from "@/components/app-header"
import { DetailPane } from "@/components/detail-pane"
import { CommitmentPage } from "@/components/commitment-page"
import { ConfirmDialog, GlossaryDialog, IngestDialog, SettingsDialog, ShortcutsDialog, type Question } from "@/components/dialogs"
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
import { useIsMobile } from "@/hooks/use-mobile"
import { useCanReview } from "@/lib/can-review"
import { STAGE_INFO, type Stage } from "@/lib/labels"
import { bestFirst, confirmed, inStrategyOrder, rowCleanTitle, shown, verified } from "@/lib/rows"
import { introSeen } from "@/lib/intro"
import { isShortcut } from "@/lib/shortcuts"

/**
 * The page: Overview (what the public record says about the strategy), one commitment on its own
 * (what a link points at), or Review (where that record is built: stages along the top, the
 * commitments in the middle, the detail beside them).
 */
export function WorkspacePage() {
  const [params, setParams] = useSearchParams()
  // an address into the review (a stage, a row, a match) opens the review; everything else the overview
  const view: View =
    params.get("view") === "commitment"
      ? "commitment"
      : params.get("view") === "review" || (params.get("view") !== "overview" && ["stage", "row", "match", "q"].some((k) => params.has(k)))
      ? "review"
      : "overview"
  // an address to a row without a stage (an older link) looks in every stage, so the row opens
  const stage = params.get("stage") ?? (params.has("row") || params.has("match") ? "all" : "confirm")
  // a plain address to the review names no stage: it opens on the first with something waiting
  const unplaced = view === "review" && !["stage", "row", "match"].some((k) => params.has(k))
  const kind = params.get("type") ?? "all"
  const q = params.get("q") ?? ""
  const cursor = params.get("row") ? Number(params.get("row")) : null

  const setParam = useCallback(
    (key: string, value: string | null, fallback = "") =>
      setParams((p) => {
        if (value === null || value === fallback) p.delete(key)
        else p.set(key, value)
        return p
      }, { replace: true }),
    [setParams],
  )

  // The search box keeps its own text, so typing isn't held back by the request; the URL follows.
  const [text, setText] = useState(q)
  // Only when the text differs from the URL: writing an unchanged q would rebuild the URL from
  // stale params and wipe whatever was set since, such as the open row.
  useEffect(() => {
    if (text.trim() === q) return
    const t = setTimeout(() => setParam("q", text.trim()), 250)
    return () => clearTimeout(t)
  }, [text, q, setParam])

  // The server filters by stage and search; the kind filter is applied here, so the kind
  // counts stay whole while one kind is selected.
  // mentions that are only a heading wait out of sight unless asked for
  const headings = params.get("headings") === "1"
  // a commitment's own page finds its row whatever the review was last filtered to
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
  const current = rows.find((r) => r.id === cursor) ?? null
  // only what a person confirmed has a page of its own; any of its mentions leads to it
  const published = view === "commitment" ? ws.data?.rows.find((r) => r.commitments.length > 0 && confirmed(r) && r.group.some((m) => m.id === cursor)) : undefined
  // To review works match by match, not row by row
  const reviewing = stage === "review"
  const items = useMemo(() => (reviewing ? reviewItems(rows) : []), [reviewing, rows])
  const matchCursor = params.get("match") ? Number(params.get("match")) : null
  const currentItem = items.find((it) => it.match.link.id === matchCursor) ?? null
  // the next two mentions to confirm, so their marked pages are ready when the reviewer gets there
  const upcoming = useMemo(() => {
    const i = current ? rows.indexOf(current) : -1
    return rows.slice(i + 1, i + 3).filter((r) => r.stage === "confirm").map((r) => shown(r).id!)
  }, [rows, current])

  const { bulkCandidates, bulkLinks, findEvidence } = useReviewActions()
  const ingestJobs = useActiveJobs("ingest").data ?? []
  const searchJobs = useActiveJobs("find_evidence").data ?? []
  const searching = searchJobs.length > 0
  const searchingIds = useMemo(
    () => new Set(searchJobs.map((j) => Number((j.payload as { commitment_id?: number }).commitment_id))),
    [searchJobs],
  )

  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [dialog, setDialog] = useState<"settings" | "ingest" | "glossary" | "shortcuts" | "intro" | null>(
    // someone sent a link to one commitment came to read it, not to be shown around
    () => (introSeen() || view === "commitment" ? null : "intro"),
  )
  const [question, setQuestion] = useState<Question | null>(null)
  const [touring, setTouring] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const isMobile = useIsMobile()
  // a phone pays for its data: it only fetches what is opened
  usePrefetchSourcePages(isMobile ? [] : upcoming)
  const canReview = useCanReview()

  useEffect(() => {
    if (!unplaced || !stageCounts) return
    // in the order a commitment travels
    setParam("stage", (["confirm", "search", "review"] as const).find((s) => (stageCounts[s] ?? 0) > 0) ?? "done")
  }, [unplaced, stageCounts, setParam])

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

  // the stage goes into the address with the row, so a row address without one stays an old link
  const open = useCallback(
    (id: number | null) =>
      setParams((p) => {
        if (!p.has("stage")) p.set("stage", stage)
        if (id === null) p.delete("row")
        else p.set("row", String(id))
        return p
      }, { replace: true }),
    [setParams, stage],
  )

  // set while a view is being switched to, so focus moves with it and not on a first load
  const arriving = useRef(false)
  useEffect(() => {
    if (!arriving.current) return
    // a heading appears once its data has loaded; until then, the view itself
    const title = document.getElementById(view === "review" ? "main" : `${view}-title`)
    ;(title ?? document.getElementById("main"))?.focus({ preventScroll: true })
    // a commitment that is still loading gets its focus when it comes (publishedTitle changes)
    arriving.current = !title && view === "commitment"
  }, [view, publishedTitle])
  /**
   * Switch views as a cross-fade where the browser can (view transitions), then put focus on the
   * new view's heading, so neither keyboard nor screen reader is left on something that's gone.
   */
  const goTo = useCallback(
    (next: View, extra?: (p: URLSearchParams) => void, moveFocus = true) => {
      const update = () =>
        flushSync(() =>
          setParams((p) => {
            p.set("view", next)
            extra?.(p)
            return p
          }),
        )
      arriving.current = moveFocus
      if (document.startViewTransition) document.startViewTransition(update)
      else update()
    },
    [setParams],
  )
  // the control that made a decision goes away with it: focus moves to what comes next, so a
  // keyboard or screen reader user goes on from there and not from the top of the page
  const decided = useRef(false)
  const detailId = reviewing ? currentItem?.match.link.id : current?.id
  useEffect(() => {
    if (!decided.current) return
    decided.current = false
    ;(document.querySelector<HTMLElement>("[data-detail-title]") ?? document.getElementById("main"))?.focus({ preventScroll: true })
  }, [detailId])
  /** After a decision on a row, the next one (or the one before, at the end) takes its place. */
  const moveOnFrom = useCallback(
    (id: number) => {
      const i = rows.findIndex((r) => r.id === id)
      decided.current = true
      open((rows[i + 1] ?? rows[i - 1])?.id ?? null)
    },
    [rows, open],
  )
  const openMatch = useCallback((id: number | null) => setParam("match", id === null ? null : String(id)), [setParam])
  const moveOnFromMatch = useCallback(
    (id: number) => {
      const i = items.findIndex((it) => it.match.link.id === id)
      decided.current = true
      openMatch((items[i + 1] ?? items[i - 1])?.match.link.id ?? null)
    },
    [items, openMatch],
  )
  /** From a commitment elsewhere to its first match in the review queue. */
  const reviewMatches = (row: WorkspaceRow) =>
    setParams((p) => {
      p.set("stage", "review")
      p.set("match", String(bestFirst(row)[0].link.id))
      p.delete("row")
      return p
    })
  /** Open a row in the review, in the stage it is in. */
  const openInReview = (row: WorkspaceRow) => {
    // filters left over from an earlier visit could hide the row asked for
    setText("")
    goTo("review", (p) => {
      p.set("stage", row.stage)
      p.delete("type")
      p.delete("q")
      p.delete("headings")
      if (row.stage === "review" && row.pending.length) {
        // To review works match by match: open the row's best match
        p.set("match", String(bestFirst(row)[0].link.id))
        p.delete("row")
      } else {
        p.set("row", String(row.id))
        p.delete("match")
      }
    })
  }
  const leaveCommitment = (next: View) => goTo(next, (p) => p.delete("row"))
  const selectMany = (ids: number[], on: boolean) =>
    setSelected((s) => {
      const next = new Set(s)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })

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
    } else if (!current && rows.length) open(rows[0].id)
  }, [isMobile, ws.data, ws.isPlaceholderData, view, reviewing, currentItem, items, openMatch, current, rows, open])

  // Keyboard shortcuts, off while typing or while a dialog is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return
      if (view !== "review") {
        if (e.key === "?") setDialog("shortcuts")
        return
      }
      // in To review j and k walk the matches. what is open takes its own keys: c, r and 1 to 5
      const ids = reviewing ? items.map((it) => it.match.link.id!) : rows.map((r) => r.id)
      const at = reviewing ? matchCursor : cursor
      if (e.key === "?") {
        setDialog("shortcuts")
      } else if ((e.key === "j" || e.key === "k") && ids.length) {
        const i = at !== null ? ids.indexOf(at) : -1
        const next = ids[e.key === "j" ? Math.min(i + 1, ids.length - 1) : Math.max(i - 1, 0)]
        if (reviewing) openMatch(next)
        else open(next)
      } else if (e.key === "/") {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (current && !reviewing) {
        if (e.key === "x") selectMany([current.id], !selected.has(current.id))
        else if (e.key === "s" && canReview && current.stage === "search" && !searching) void startSearch(current.commitments.map((m) => m.id!))
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  const picked = rows.filter((r) => selected.has(r.id))
  const byStage = (s: Stage) => picked.filter((r) => r.stage === s)
  const mentions = byStage("confirm").flatMap((r) => r.group.filter((c) => c.review_status === "unreviewed"))
  const matchIds = byStage("review").flatMap((r) => r.pending.map((lv) => lv.link.id!))
  const searchIds = byStage("search").flatMap((r) => r.commitments.map((m) => m.id!))
  const clear = () => setSelected(new Set())

  const askMentions = (decision: "accept" | "reject") => {
    const accept = decision === "accept"
    // one unverified quote would make the API turn down the whole batch, so those stay behind
    const ids = mentions.filter((c) => !accept || verified(c)).map((c) => c.id!)
    const n = ids.length
    const unfound = mentions.filter((c) => !verified(c)).length
    if (!n) {
      toast.error("None of these can be confirmed: their quotes weren't found on their pages.")
      return
    }
    const named = `${n} source ${n === 1 ? "mention" : "mentions"}`
    setQuestion({
      title: accept ? `Confirm ${named}?` : `Reject ${named}?`,
      body: [
        accept ? "Each becomes a commitment, with the type and title suggested for it." : "They leave the list and are not searched for evidence.",
        unfound > 0 && (accept
          ? `${unfound} more ${unfound === 1 ? "is" : "are"} left out: the quote wasn't found on its page.`
          : `${unfound} of them ${unfound === 1 ? "has" : "have"} a quote that wasn't found on its page.`),
        "This can't be undone here.",
      ].filter(Boolean).join(" "),
      action: accept ? `Confirm ${n}` : `Reject ${n}`,
      reject: !accept,
      onConfirm: () =>
        bulkCandidates.mutate(accept ? { accept: ids, reject: [] } : { accept: [], reject: ids }, {
          onSuccess: () => {
            toast.success(`${named} ${accept ? "confirmed" : "rejected"}.`)
            clear()
          },
        }),
    })
  }
  const askMatches = (decision: "accept" | "reject") => {
    const n = matchIds.length
    const matches = `${n} ${n === 1 ? "match" : "matches"}`
    const accept = decision === "accept"
    setQuestion({
      title: accept ? `Confirm ${matches}?` : `Reject ${matches}?`,
      body: `${accept ? "Each counts as evidence, with the relationship suggested for it." : "They won't count as evidence."} This can't be undone here.`,
      action: accept ? `Confirm ${n}` : `Reject ${n}`,
      reject: !accept,
      onConfirm: () =>
        bulkLinks.mutate(accept ? { accept: matchIds, reject: [] } : { accept: [], reject: matchIds }, {
          onSuccess: () => {
            toast.success(`${matches} ${accept ? "confirmed" : "rejected"}.`)
            clear()
          },
        }),
    })
  }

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
      <KindFilter counts={kindCounts} kind={kind} onKind={(k) => setParam("type", k, "all")}>
        {selected.size > 0 && (
          <div role="region" aria-label="Bulk actions" className="layer-surface flex min-w-0 items-center gap-x-1 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] @xl:gap-x-2 @xl:px-2 pointer-coarse:py-0">
            <span className="type-label shrink-0 px-1">{selected.size} selected</span>
            {/* right by the count: a long bar scrolls sideways, and this must stay in sight */}
            <Button size="sm" variant="ghost" onClick={clear}>Clear</Button>
            {mentions.length > 0 && (
              <>
                <Button size="sm" disabled={!canReview} onClick={() => askMentions("accept")}>
                  <CheckIcon data-icon="inline-start" />
                  Confirm {byStage("confirm").length}
                </Button>
                <Button size="sm" variant="ghost" disabled={!canReview} onClick={() => askMentions("reject")}>
                  <XIcon data-icon="inline-start" />
                  Reject
                </Button>
              </>
            )}
            {searchIds.length > 0 && (
              <Button size="sm" disabled={!canReview} onClick={async () => { if (await startSearch(searchIds)) clear() }}>
                <SearchIcon data-icon="inline-start" />
                Find evidence {byStage("search").length}
              </Button>
            )}
            {matchIds.length > 0 && (
              <>
                <Button size="sm" disabled={!canReview} onClick={() => askMatches("accept")}>
                  <CheckIcon data-icon="inline-start" />
                  Confirm matches
                </Button>
                <Button size="sm" variant="ghost" disabled={!canReview} onClick={() => askMatches("reject")}>
                  <XIcon data-icon="inline-start" />
                  Reject
                </Button>
              </>
            )}
          </div>
        )}
        {selected.size === 0 && stage === "search" && rows.length > 0 && (
          <Button size="sm" disabled={!canReview || searching} onClick={() => void startSearch(rows.flatMap((r) => r.commitments.map((m) => m.id!)))}>
            <SearchIcon data-icon="inline-start" />
            Find evidence for all {rows.length}
          </Button>
        )}
        {selected.size === 0 && hiddenHeadings > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setParam("headings", "1")}>
            Show {hiddenHeadings} {hiddenHeadings === 1 ? "heading" : "headings"}
          </Button>
        )}
        {selected.size === 0 && headings && (
          <Button size="sm" variant="ghost" onClick={() => setParam("headings", null)}>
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
          <ReviewQueue items={items} cursor={matchCursor} onOpen={openMatch} />
        ) : (
        <Ledger
          rows={rows}
          filtered={q !== "" || kind !== "all"}
          showStage={stage === "all" || stage === "rejected"}
          cursor={cursor}
          selected={selected}
          onOpen={open}
          onSelectMany={selectMany}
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
      onReview={reviewMatches}
    />
  )

  return (
    <div className="flex h-svh flex-col gap-2 p-2 md:gap-3 md:p-3 print:block print:h-auto print:p-0">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:bg-background focus:px-3 focus:py-2 focus:ring-2 focus:ring-ring"
      >
        Skip to main content
      </a>
      <AppHeader
        view={view}
        onView={(v) => (view === "commitment" ? leaveCommitment(v) : goTo(v))}
        stage={stage}
        counts={counts}
        onStage={(s) => setParam("stage", s)}
        q={text}
        onQ={setText}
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
        <main key="overview" id="main" tabIndex={-1} className="layer-panel min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] outline-none motion-safe:scroll-smooth print:overflow-visible print:border-0 print:shadow-none">
          <Overview
            onOpen={(row) => goTo("commitment", (p) => p.set("row", String(row.id)))}
            onReview={() => {
              setText("")
              goTo("review", (p) => {
                p.delete("type")
                p.delete("q")
                p.delete("headings")
                p.delete("stage")
                p.delete("row")
                p.delete("match")
              })
            }}
          />
        </main>
      ) : view === "commitment" ? (
        <main key="commitment" id="main" tabIndex={-1} className="layer-panel min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] outline-none print:overflow-visible print:border-0 print:shadow-none">
          {published ? (
            <CommitmentPage
              row={published}
              documents={ws.data!.documents}
              onOverview={() => leaveCommitment("overview")}
              onReview={() => openInReview(published)}
            />
          ) : ws.isError ? (
            <Card className="m-5"><p role="alert" className="text-destructive">Could not load the commitment: {(ws.error as Error).message}</p></Card>
          ) : !ws.data || ws.isPlaceholderData ? (
            <Card className="m-5"><p role="status" className="text-muted-foreground">Loading…</p></Card>
          ) : (
            <Card className="m-5 items-start gap-3">
              <h2 className="type-title">No confirmed commitment here</h2>
              <p className="type-secondary max-w-prose">Nobody has confirmed this promise, or it was rejected since the link was made.</p>
              <Button onClick={() => leaveCommitment("overview")}>See all commitments</Button>
            </Card>
          )}
        </main>
      ) : isMobile ? (
        <>
          <main key={stage} id="main" tabIndex={-1} data-tour="list" className="layer-panel min-h-0 flex-1 scroll-pt-9 overflow-y-auto outline-none">{table}</main>
          <Sheet open={!!detail} onOpenChange={(o) => !o && (reviewing ? openMatch(null) : open(null))}>
            <SheetContent className="gap-0 data-[side=right]:w-full sm:max-w-lg">
              <SheetHeader>
                <SheetTitle className="sr-only">{current ? rowCleanTitle(current) : "Details"}</SheetTitle>
                <SheetDescription className="sr-only">Details of the selected commitment</SheetDescription>
              </SheetHeader>
              <div key={detailId} className="scroll-fade-t min-h-0 flex-1 overflow-y-auto [--scroll-fade-size:1.25rem]">{detail}</div>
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
                    keeps a line from being cut in half at the panel's edge */}
                <div key={detailId} className="scroll-fade-t h-full overflow-y-auto [--scroll-fade-size:1.25rem] [scrollbar-gutter:stable]">
                  {/* a list with something in it opens its first item by itself */}
                  {detail || (ws.data && listed === 0 && <Card className="m-5"><p className="type-secondary">Nothing to open.</p></Card>)}
                </div>
              </aside>
            </ResizablePanel>
          </ResizablePanelGroup>
        </>
      )}

      <ConfirmDialog question={question} onClose={() => setQuestion(null)} />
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
