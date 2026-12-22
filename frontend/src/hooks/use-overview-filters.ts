import { useSearchParams } from "react-router"

import { useMeta } from "@/api/hooks"
import { DEADLINES, VERDICTS, asDay, topicOf, yearOf, type ListFilter } from "@/lib/overview"

const FILTERS = ["record", "topic", "by", "due", "since"] as const
type Filter = (typeof FILTERS)[number]

/**
 * What the list of promises is narrowed to, and the functions that change it. It lives in the
 * address: it can be shared, and Back returns to it.
 */
export function useOverviewFilters() {
  const [params, setParams] = useSearchParams()
  const topics = useMeta().data?.topics ?? []
  const set = (key: Filter) => (value: string | null) =>
    setParams((p) => {
      if (value) p.set(key, value)
      else p.delete(key)
      return p
    }, { replace: true })

  const filter: ListFilter = {
    verdict: VERDICTS.find((v) => v.key === params.get("record")) ?? null,
    topic: topicOf(params.get("topic"), topics),
    by: yearOf(params.get("by")),
    due: DEADLINES.find((d) => d.key === params.get("due")) ?? null,
    since: asDay(params.get("since")),
  }
  return {
    filter,
    setVerdict: set("record"),
    setDue: set("due"),
    setSince: set("since"),
    showAll: () =>
      setParams((p) => {
        for (const key of FILTERS) p.delete(key)
        return p
      }, { replace: true }),
  }
}
