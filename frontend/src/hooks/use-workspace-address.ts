import { useCallback, useMemo } from "react"
import { useLocation, useNavigate, useSearchParams } from "react-router"

import type { WorkspaceRow } from "@/api/client"
import { useIsMobile } from "@/hooks/use-mobile"
import { useSearchText } from "@/hooks/use-search-text"
import { bestFirst } from "@/lib/rows"

/**
 * What the review's address says is on screen (the stage, the filters, the open row or match), and the functions that change it. Keeping it in the address makes every place a link.
 */
export function useWorkspaceAddress() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const { state } = useLocation()
  /** It lies over the list it was opened from, which is one step back. */
  const overList = !!(state as { overList?: boolean } | null)?.overList
  const { q, text, setText } = useSearchText()
  // an address to a row without a stage (an older link) looks in every stage, so the row opens
  const stage = params.get("stage") ?? (params.has("row") || params.has("match") ? "all" : "confirm")
  // a plain address to the review names no stage: it opens on the first with something waiting
  const unplaced = !["stage", "row", "match"].some((k) => params.has(k))
  /** The kinds of promise listed; none means all. */
  const kinds = useMemo(() => params.getAll("type").filter((k) => k !== "all"), [params])
  // mentions that are only a heading wait out of sight unless asked for
  const headings = params.get("headings") === "1"
  const rowId = params.get("row") ? Number(params.get("row")) : null
  const messageId = params.get("message") ? Number(params.get("message")) : null
  /** The kinds of readers' messages listed; none means all. */
  const about = useMemo(() => params.getAll("about"), [params])
  const matchId = params.get("match") ? Number(params.get("match")) : null

  const setParam = useCallback(
    (key: string, value: string | string[] | null) =>
      setParams((p) => {
        p.delete(key)
        for (const v of [value ?? []].flat()) p.append(key, v)
        return p
      }, { replace: true }),
    [setParams],
  )

  const setStage = useCallback((s: string) => setParam("stage", s), [setParam])
  const setKinds = (k: string[]) => setParam("type", k)
  const setAbout = (k: string[]) => setParam("about", k)
  const showHeadings = (on: boolean) => setParam("headings", on ? "1" : null)
  /** On a phone what opens covers the list, so the phone's own Back closes it. One after the other takes its place. */
  const open = useCallback(
    (key: "row" | "match" | "message", id: number | null) => {
      if (id === null && overList) return void navigate(-1)
      const covers = isMobile && id !== null && !params.has(key)
      setParams((p) => {
        // the stage goes into the address with it, so a row address without one stays an old link
        if (!p.has("stage")) p.set("stage", stage)
        if (id === null) p.delete(key)
        else p.set(key, String(id))
        return p
      }, { replace: !covers, state: covers || overList ? { overList: true } : null })
    },
    [params, setParams, navigate, isMobile, overList, stage],
  )
  const openMatch = useCallback((id: number | null) => open("match", id), [open])
  const openRow = useCallback((id: number | null) => open("row", id), [open])
  const openMessage = useCallback((id: number | null) => open("message", id), [open])
  /** From a commitment to its first match in the review. */
  const reviewMatches = (row: WorkspaceRow) =>
    setParams((p) => {
      p.set("stage", "review")
      p.set("match", String(bestFirst(row)[0].link.id))
      p.delete("row")
      return p
    })

  return {
    stage, unplaced, kinds, q, headings, rowId, matchId, messageId, about, openMessage, setAbout,
    text, setText, setStage, setKinds, showHeadings, openRow, openMatch, reviewMatches,
  }
}

export type WorkspaceAddress = ReturnType<typeof useWorkspaceAddress>
