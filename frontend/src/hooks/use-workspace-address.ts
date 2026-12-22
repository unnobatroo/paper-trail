import { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useSearchParams } from "react-router"

import type { WorkspaceRow } from "@/api/client"
import { bestFirst } from "@/lib/rows"

/** The pages there are: every promise, one promise, and the review. */
export type View = "overview" | "commitment" | "review"

/** Which view an address opens: one into the review (a stage, a row, a match) the review, everything else the overview. */
function viewOf(params: URLSearchParams): View {
  const view = params.get("view")
  if (view === "commitment") return "commitment"
  if (view === "review") return "review"
  if (view !== "overview" && ["stage", "row", "match", "q"].some((k) => params.has(k))) return "review"
  return "overview"
}

/**
 * What the web address says is on screen (the view, the stage, the filters, the open row or
 * match), and the functions that change it. Keeping it in the address makes every place a link.
 */
export function useWorkspaceAddress() {
  const [params, setParams] = useSearchParams()
  const view = viewOf(params)
  // an address to a row without a stage (an older link) looks in every stage, so the row opens
  const stage = params.get("stage") ?? (params.has("row") || params.has("match") ? "all" : "confirm")
  // a plain address to the review names no stage: it opens on the first with something waiting
  const unplaced = view === "review" && !["stage", "row", "match"].some((k) => params.has(k))
  const kind = params.get("type") ?? "all"
  const q = params.get("q") ?? ""
  // mentions that are only a heading wait out of sight unless asked for
  const headings = params.get("headings") === "1"
  const rowId = params.get("row") ? Number(params.get("row")) : null
  const matchId = params.get("match") ? Number(params.get("match")) : null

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

  const setStage = useCallback((s: string) => setParam("stage", s), [setParam])
  const setKind = (k: string) => setParam("type", k, "all")
  const showHeadings = (on: boolean) => setParam("headings", on ? "1" : null)
  const openMatch = useCallback((id: number | null) => setParam("match", id === null ? null : String(id)), [setParam])
  // the stage goes into the address with the row, so a row address without one stays an old link
  const openRow = useCallback(
    (id: number | null) =>
      setParams((p) => {
        if (!p.has("stage")) p.set("stage", stage)
        if (id === null) p.delete("row")
        else p.set("row", String(id))
        return p
      }, { replace: true }),
    [setParams, stage],
  )
  /** From a commitment elsewhere to its first match in the review. */
  const reviewMatches = (row: WorkspaceRow) =>
    setParams((p) => {
      p.set("stage", "review")
      p.set("match", String(bestFirst(row)[0].link.id))
      p.delete("row")
      return p
    })

  // set while a view is being switched to, so focus moves with it and not on a first load
  const arrivingRef = useRef(false)
  /**
   * Switch views as a cross-fade where the browser can (view transitions). Focus then goes to the
   * new view's heading (useFocusMoves), so neither keyboard nor screen reader is left on something
   * that's gone.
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
      arrivingRef.current = moveFocus
      if (document.startViewTransition) document.startViewTransition(update)
      else update()
    },
    [setParams],
  )
  const openCommitment = (row: WorkspaceRow) => goTo("commitment", (p) => p.set("row", String(row.id)))
  const leaveCommitment = (next: View) => goTo(next, (p) => p.delete("row"))
  /** Open the review afresh, with nothing filtered and nothing open. */
  const startReview = () => {
    setText("")
    goTo("review", (p) => ["type", "q", "headings", "stage", "row", "match"].forEach((k) => p.delete(k)))
  }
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
        // Judging works match by match: open the row's best match
        p.set("match", String(bestFirst(row)[0].link.id))
        p.delete("row")
      } else {
        p.set("row", String(row.id))
        p.delete("match")
      }
    })
  }

  return {
    view, stage, unplaced, kind, q, headings, rowId, matchId,
    text, setText, setStage, setKind, showHeadings, openRow, openMatch, reviewMatches,
    arrivingRef, goTo, openCommitment, leaveCommitment, startReview, openInReview,
  }
}

export type WorkspaceAddress = ReturnType<typeof useWorkspaceAddress>
