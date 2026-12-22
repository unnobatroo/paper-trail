import { useCallback, useEffect, useMemo } from "react"
import { toast } from "sonner"

import type { WorkspaceRow } from "@/api/client"
import { useActiveJobs, usePrefetchSourcePages, useReviewActions, useWorkspace } from "@/api/hooks"
import { useBulkActions } from "@/hooks/use-bulk-actions"
import { useIsMobile } from "@/hooks/use-mobile"
import type { WorkspaceAddress } from "@/hooks/use-workspace-address"
import { inStrategyOrder, mentionOf, reviewItems, shown } from "@/lib/rows"

/**
 * What the review works on: the rows the address asks for, the matches in them, which one is open,
 * and the searches running for them. It lives with the app and not in the review page, so a bulk
 * decision or a search still on its way is not lost when the page is left.
 */
export function useReviewWork(address: WorkspaceAddress) {
  const { view, stage, unplaced, kind, q, headings, rowId, matchId, setStage, openRow, openMatch } = address
  const isMobile = useIsMobile()

  // The server filters by stage and search; the kind filter is applied here, so the kind
  // counts stay whole while one kind is selected. A commitment's own page finds its row whatever
  // the review was last filtered to.
  const ws = useWorkspace(view === "commitment" ? { stage: "all", type: "all", q: "", headings: false } : { stage, type: "all", q, headings })
  const stageRows: WorkspaceRow[] = useMemo(() => inStrategyOrder(ws.data?.rows ?? []), [ws.data])
  const kindCounts = useMemo(() => {
    const n: Record<string, number> = {}
    for (const r of stageRows) n[r.kind] = (n[r.kind] ?? 0) + 1
    return n
  }, [stageRows])
  const rows = useMemo(() => (kind === "all" ? stageRows : stageRows.filter((r) => r.kind === kind)), [stageRows, kind])
  const stageCounts = ws.data?.stage_counts
  const hiddenByKind = ws.data?.hidden_headings ?? {}
  const hiddenHeadings = kind === "all" ? Object.values(hiddenByKind).reduce((n, c) => n + c, 0) : (hiddenByKind[kind] ?? 0)

  // judging works match by match, not row by row
  const judging = stage === "review"
  const items = useMemo(() => (judging ? reviewItems(rows) : []), [judging, rows])
  const current = rows.find((r) => r.id === rowId) ?? null
  const currentItem = items.find((it) => it.match.link.id === matchId) ?? null

  // the next two pages to look at, so they are ready when the reviewer gets there. a phone pays
  // for its data: it only fetches what is opened
  const upcoming = useMemo(() => {
    if (view !== "review") return []
    if (judging) {
      const i = currentItem ? items.indexOf(currentItem) : -1
      return items.slice(i + 1, i + 3).map((it) => mentionOf(it).id!)
    }
    const i = current ? rows.indexOf(current) : -1
    return rows.slice(i + 1, i + 3).filter((r) => r.stage === "confirm").map((r) => shown(r).id!)
  }, [view, judging, items, currentItem, rows, current])
  usePrefetchSourcePages(isMobile ? [] : upcoming)

  const { findEvidence } = useReviewActions()
  const searchJobs = useActiveJobs("find_evidence").data ?? []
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
    if (isMobile || !ws.data || ws.isPlaceholderData || view !== "review") return
    if (judging) {
      if (!currentItem && items.length) openMatch(items[0].match.link.id!)
    } else if (!current && rows.length) openRow(rows[0].id)
  }, [isMobile, ws.data, ws.isPlaceholderData, view, judging, currentItem, items, openMatch, current, rows, openRow])

  return {
    ws, rows, kindCounts, hiddenHeadings, counts: (stageCounts ?? {}) as Record<string, number>,
    judging, items, current, currentItem,
    searchJobs, searchingIds, searching: searchJobs.length > 0, startSearch,
    bulk: useBulkActions(rows),
  }
}

export type ReviewWork = ReturnType<typeof useReviewWork>
