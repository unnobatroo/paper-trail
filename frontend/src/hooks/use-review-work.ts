import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import type { WorkspaceRow } from "@/api/client"
import { useActiveJobs, useMeta, usePrefetchDesk, useReviewActions, useWorkspace } from "@/api/hooks"
import { useBulkActions } from "@/hooks/use-bulk-actions"
import { useLeaving } from "@/hooks/use-leaving"
import { useIsMobile } from "@/hooks/use-mobile"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import { byTopic, mentionOf, reviewItems, shown } from "@/lib/rows"

/**
 * What the review works on: the rows the address asks for, the matches in them, which one is open,
 * and the searches running for them. It lives with the page and not in the list or the desk, so a bulk
 * decision or a search still on its way is not lost when another stage is opened.
 */
export function useReviewWork(address: WorkspaceAddress) {
  const { stage, unplaced, kinds, q, headings, rowId, matchId, setStage, openRow, openMatch } = address
  const isMobile = useIsMobile()

  // The server filters by stage and search; the kind filter is applied here, so the kind
  // counts stay whole while some are picked.
  // what readers sent can be about any promise, and a search there looks through the messages
  const readers = stage === "readers"
  const ws = useWorkspace(readers ? { stage: "all", type: "all", q: "", headings: false } : { stage, type: "all", q, headings })
  const stageRows = ws.data?.rows ?? NO_ROWS
  const kindCounts = useMemo(() => {
    const n: Record<string, number> = {}
    for (const r of stageRows) n[r.kind] = (n[r.kind] ?? 0) + 1
    return n
  }, [stageRows])
  const ofKind = useMemo(() => readers ? NO_ROWS : stageRows.filter(isOf(kinds)), [readers, stageRows, kinds])
  const stageCounts = ws.data?.stage_counts
  const hiddenByKind = ws.data?.hidden_headings ?? {}
  const hiddenHeadings = Object.entries(hiddenByKind).reduce((n, [kind, c]) => (isOf(kinds)({ kind }) ? n + c : n), 0)

  // judging works match by match, not row by row
  const judging = stage === "review"
  const { judged, markJudged } = useJudged(q)
  const { waiting, checked } = useMemo(() => judging ? stillWaiting(ofKind, judged, kinds) : { waiting: ofKind, checked: NO_ROWS }, [judging, ofKind, judged, kinds])
  const meta = useMeta()
  // the topics give the list its order: until they are known there is none
  const topics = meta.data?.topics ?? (meta.isError ? NO_TOPICS : undefined)
  const groups = useMemo(() => (topics ? byTopic([...waiting, ...checked], topics) : []), [waiting, checked, topics])
  const checkedIds = useMemo(() => new Set(checked.map((r) => r.id)), [checked])
  // everything that goes through the list goes in its order
  const rows = useMemo(() => groups.flatMap((g) => g.rows), [groups])
  const items = useMemo(() => judging ? reviewItems(rows) : [], [judging, rows])
  const toJudge = useMemo(() => items.filter((it) => !checkedIds.has(it.row.id)), [items, checkedIds])
  const current = rows.find((r) => r.id === rowId) ?? null
  const currentItem = items.find((it) => it.match.link.id === matchId) ?? null

  // the next two to look at, so they are ready when the reviewer gets there. a phone pays
  // for its data: it only fetches what is opened
  const coming = useMemo(() => (judging && !isMobile ? items.slice(currentItem ? items.indexOf(currentItem) + 1 : 0).filter((it) => toJudge.includes(it)).slice(0, 2) : []), [judging, isMobile, items, currentItem, toJudge])
  const upcoming = useMemo(() => {
    if (judging) return coming.map((it) => mentionOf(it).id!)
    const i = current ? rows.indexOf(current) : -1
    return rows.slice(i + 1, i + 3).filter((r) => r.stage === "confirm").map((r) => shown(r).id!)
  }, [judging, coming, rows, current])
  usePrefetchDesk(isMobile ? [] : upcoming, coming.map((it) => it.match.link.id!))

  const { findEvidence } = useReviewActions()
  const searchJobs = useActiveJobs("find_evidence").data ?? NO_JOBS
  const searchingIds = useMemo(
    () => new Set(searchJobs.map((j) => Number((j.payload as { commitment_id?: number }).commitment_id))),
    [searchJobs],
  )
  /** One search after another; the first failure stops the rest. */
  const startSearch = useCallback(
    async (searched: WorkspaceRow[]) => {
      for (const id of searched.flatMap((r) => r.commitments.map((m) => m.id!))) {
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

  // a plain address to the review opens on the first stage with something waiting, in the order
  // a commitment travels
  useEffect(() => {
    if (!unplaced || !stageCounts) return
    setStage((["confirm", "search", "review"] as const).find((s) => (stageCounts[s] ?? 0) > 0) ?? "done")
  }, [unplaced, stageCounts, setStage])

  // A wide screen always has something on the desk: the first row or match, until one is picked.
  useEffect(() => {
    // placeholder rows are the previous stage's: picking one would replace the row asked for
    if (isMobile || !ws.data || ws.isPlaceholderData) return
    if (judging) {
      if (!currentItem && toJudge.length) openMatch(toJudge[0].match.link.id!)
    } else if (!current && rows.length) openRow(rows[0].id)
  }, [isMobile, ws.data, ws.isPlaceholderData, judging, currentItem, toJudge, openMatch, current, rows, openRow])

  const counts: Record<string, number> = stageCounts ?? {}
  return {
    ws, rows, kindCounts, hiddenHeadings, counts,
    /** No strategy has been read yet. */
    nothingRead: Object.values(counts).every((n) => !n),
    judging, items, current, currentItem,
    /** The matches in the list that nobody has decided yet. */
    toJudge,
    /** The promises by topic; to judge, with those whose last match was decided in this visit. */
    groups, checkedIds, left: waiting.length, markJudged,
    /** The list of what was asked for isn't there yet. */
    listing: !ws.data || (ws.isPlaceholderData && !(judging ? toJudge : ws.data.rows).length) || !topics,
    /** Several can be ticked and dealt with at once: what is decided has nothing left to do. */
    selectable: !judging && stage !== "done" && stage !== "rejected",
    leaving: useLeaving(),
    searchJobs, searchingIds, searching: searchJobs.length > 0, startSearch,
    bulk: useBulkActions(rows),
  }
}

/** Whether something is one of the kinds picked: none picked means any. */
const isOf = (kinds: string[]) => (r: { kind: string }) => !kinds.length || kinds.includes(r.kind)

const NO_TOPICS: [] = []
const NO_ROWS: WorkspaceRow[] = []
const NO_JOBS: [] = []

/** A match decided in this visit, with its promise as it was before the first of its matches was. */
type Judged = { id: number; row: WorkspaceRow; q: string }

/**
 * What was decided in this visit. It stays in the list with a tick, so nothing moves under the
 * reviewer's hands, and a promise can be opened and corrected.
 */
function useJudged(q: string) {
  const [all, setAll] = useState<Judged[]>([])
  const markJudged = useCallback(
    (id: number, row: WorkspaceRow) =>
      setAll((all) => (all.some((j) => j.id === id) ? all : [...all, { id, q, row: all.find((j) => j.row.id === row.id)?.row ?? row }])),
    [q],
  )
  // whether a promise fits another search only the server knows
  const judged = useMemo(() => (q ? all.filter((j) => j.q === q) : all), [all, q])
  return { judged, markJudged }
}

/** The rows with matches left to judge, and the ones this visit finished. The server's list may be a decision behind. */
function stillWaiting(rows: WorkspaceRow[], judged: Judged[], kinds: string[]) {
  const decided = new Set(judged.map((j) => j.id))
  const waiting = rows.map((r) => ({ ...r, pending: r.pending.filter((m) => !decided.has(m.link.id!)) })).filter((r) => r.pending.length > 0)
  const open = new Set(waiting.map((r) => r.id))
  const checked = [...new Map(judged.map((j) => [j.row.id, j.row])).values()].filter((r) => !open.has(r.id) && isOf(kinds)(r))
  return { waiting, checked }
}

export type ReviewWork = ReturnType<typeof useReviewWork>
