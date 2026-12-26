import { useCallback } from "react"
import { useSearchParams } from "react-router"

import type { WorkspaceRow } from "@/api/client"
import { useSearchText } from "@/hooks/use-search-text"
import { bestFirst } from "@/lib/rows"

/**
 * What the review's address says is on screen (the stage, the filters, the open row or match), and the functions that change it. Keeping it in the address makes every place a link.
 */
export function useWorkspaceAddress() {
  const [params, setParams] = useSearchParams()
  const { q, text, setText } = useSearchText()
  // an address to a row without a stage (an older link) looks in every stage, so the row opens
  const stage = params.get("stage") ?? (params.has("row") || params.has("match") ? "all" : "confirm")
  // a plain address to the review names no stage: it opens on the first with something waiting
  const unplaced = !["stage", "row", "match"].some((k) => params.has(k))
  const kind = params.get("type") ?? "all"
  // mentions that are only a heading wait out of sight unless asked for
  const headings = params.get("headings") === "1"
  const rowId = params.get("row") ? Number(params.get("row")) : null
  const messageId = params.get("message") ? Number(params.get("message")) : null
  /** The kind of reader's message listed. */
  const about = params.get("about")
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

  const setStage = useCallback((s: string) => setParam("stage", s), [setParam])
  const setKind = (k: string) => setParam("type", k, "all")
  const setAbout = (k: string | null) => setParam("about", k)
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
  const openMessage = useCallback((id: number | null) => setParam("message", id === null ? null : String(id)), [setParam])
  /** From a commitment to its first match in the review. */
  const reviewMatches = (row: WorkspaceRow) =>
    setParams((p) => {
      p.set("stage", "review")
      p.set("match", String(bestFirst(row)[0].link.id))
      p.delete("row")
      return p
    })

  return {
    stage, unplaced, kind, q, headings, rowId, matchId, messageId, about, openMessage, setAbout,
    text, setText, setStage, setKind, showHeadings, openRow, openMatch, reviewMatches,
  }
}

export type WorkspaceAddress = ReturnType<typeof useWorkspaceAddress>
