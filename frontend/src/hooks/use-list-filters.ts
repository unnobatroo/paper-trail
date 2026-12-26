import { useMemo } from "react"
import { useSearchParams } from "react-router"

import { useMeta } from "@/api/hooks"
import { DEADLINES, asDay, topicOf, yearOf, type ListFilter } from "@/lib/filters"
import { RESULTS } from "@/lib/results"

const FILTERS = ["record", "topic", "by", "due", "since"]

/**
 * What the list of promises is narrowed to, and the functions that change it. It lives in the
 * address: it can be shared, and Back returns to it.
 */
export function useListFilters() {
  const [params, setParams] = useSearchParams()
  const topics = useMeta().data?.topics
  const setter = (key: "topic" | "record") => (values: string[]) =>
    setParams((p) => {
      p.delete(key)
      for (const value of values) p.append(key, value)
      return p
    }, { replace: true })

  const filter = useMemo((): ListFilter => ({
    results: RESULTS.filter((r) => params.getAll("record").includes(r.key)),
    topics: [...new Set(params.getAll("topic"))].map((code) => topicOf(code, topics ?? [])).filter((t) => t !== null),
    by: yearOf(params.get("by")),
    due: DEADLINES.find((d) => d.key === params.get("due")) ?? null,
    since: asDay(params.get("since")),
  }), [params, topics])
  return {
    filter,
    setTopics: setter("topic"),
    setResults: setter("record"),
    showAll: () =>
      setParams((p) => {
        for (const key of FILTERS) p.delete(key)
        return p
      }, { replace: true }),
  }
}
