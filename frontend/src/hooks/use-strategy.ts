import { useMemo } from "react"

import { useMeta, useStrategyMap, useWorkspace } from "@/api/hooks"
import { toPromises } from "@/lib/promises"
import { confirmed } from "@/lib/rows"

const EVERYTHING = { stage: "all", type: "all", q: "", headings: false }
/** A visitor's page isn't refetched each time they come back to the tab: the record changes slowly. */
const FRESH_FOR = 5 * 60_000

/** The strategy as the public pages show it: its promises, and the map that draws its pages. */
export function useStrategy() {
  const workspace = useWorkspace(EVERYTHING, FRESH_FOR)
  const meta = useMeta()
  const rows = workspace.data?.rows
  const map = useStrategyMap(useMemo(() => rows?.map(confirmed).find(Boolean)?.document_id, [rows]))
  // not the map: it takes seconds when the server has to read the pdf first, and only draws the pages
  const ready = rows && meta.data

  const promises = useMemo(
    () => (ready ? toPromises(rows, meta.data.topics, map.data) : undefined),
    [ready, rows, meta.data, map.data],
  )
  return {
    promises,
    map: map.data,
    mapComing: map.isLoading,
    documents: workspace.data?.documents,
    /** How many are in each step of the review. */
    counts: workspace.data?.stage_counts,
    failed: (workspace.isError && !workspace.data) || (meta.isError && !meta.data),
    retry: () => {
      void workspace.refetch()
      void meta.refetch()
    },
  }
}
