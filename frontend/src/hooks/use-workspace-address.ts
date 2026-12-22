import { useCallback, useEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { useLocation, useMatch, useNavigate, useNavigationType, useSearchParams } from "react-router"

import type { WorkspaceRow } from "@/api/client"
import { PROMISES, REVIEW, promisePath, viewPath, type View } from "@/lib/address"
import { bestFirst } from "@/lib/rows"

/**
 * What the web address says is on screen (the view, the stage, the filters, the open row or
 * match), and the functions that change it. Keeping it in the address makes every place a link.
 */
export function useWorkspaceAddress() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const promise = useMatch(`${PROMISES}/:id`)
  const reviewing = useMatch(REVIEW) !== null
  const view: View = promise ? "commitment" : reviewing ? "review" : "overview"
  // an address to a row without a stage (an older link) looks in every stage, so the row opens
  const stage = params.get("stage") ?? (params.has("row") || params.has("match") ? "all" : "confirm")
  // a plain address to the review names no stage: it opens on the first with something waiting
  const unplaced = view === "review" && !["stage", "row", "match"].some((k) => params.has(k))
  const kind = params.get("type") ?? "all"
  const q = params.get("q") ?? ""
  // mentions that are only a heading wait out of sight unless asked for
  const headings = params.get("headings") === "1"
  const named = promise ? promise.params.id : params.get("row")
  const rowId = named ? Number(named) : null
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
  // Back and Forward bring their own search with them
  const { key } = useLocation()
  const [arrivedAt, setArrivedAt] = useState(key)
  const byHistory = useNavigationType() === "POP"
  if (key !== arrivedAt) {
    setArrivedAt(key)
    if (byHistory) setText(q)
  }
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
    (path: string, change?: (p: URLSearchParams) => void, moveFocus = true) => {
      // the review and the promises each have their own search and filters: none come along
      const crossing = (path === REVIEW) !== reviewing
      const next = new URLSearchParams(crossing ? undefined : params)
      change?.(next)
      const update = () =>
        flushSync(() => {
          setText(next.get("q") ?? "")
          void navigate({ pathname: path, search: next.toString() })
        })
      arrivingRef.current = moveFocus
      if (document.startViewTransition) document.startViewTransition(update)
      else update()
    },
    [navigate, params, reviewing],
  )
  const goToView = (next: Exclude<View, "commitment">, moveFocus = true) => goTo(viewPath(next), undefined, moveFocus)
  const openCommitment = (row: WorkspaceRow) => goTo(promisePath(row.id))
  /** Open the review afresh, with nothing filtered and nothing open. */
  const startReview = () => goTo(REVIEW, (p) => [...p.keys()].forEach((k) => p.delete(k)))
  /** Open a row in the review, in the stage it is in. */
  const openInReview = (row: WorkspaceRow) =>
    goTo(REVIEW, (p) => {
      p.set("stage", row.stage)
      // Judging works match by match: open the row's best match
      if (row.stage === "review" && row.pending.length) p.set("match", String(bestFirst(row)[0].link.id))
      else p.set("row", String(row.id))
    })

  return {
    view, stage, unplaced, kind, q, headings, rowId, matchId,
    text, setText, setStage, setKind, showHeadings, openRow, openMatch, reviewMatches,
    arrivingRef, goToView, openCommitment, startReview, openInReview,
  }
}

export type WorkspaceAddress = ReturnType<typeof useWorkspaceAddress>
