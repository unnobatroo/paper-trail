import { useSearchParams } from "react-router"

import { DEADLINES, VERDICTS, asDay } from "@/lib/overview"

const FILTERS = ["record", "due", "since"] as const
type Filter = (typeof FILTERS)[number]

/**
 * What the overview's list is narrowed to, and the functions that change it. It lives in the
 * address: it can be shared, and Back returns to it.
 */
export function useOverviewFilters() {
  const [params, setParams] = useSearchParams()
  const set = (key: Filter, value: string | null) =>
    setParams((p) => {
      if (value) p.set(key, value)
      else p.delete(key)
      return p
    }, { replace: true })

  return {
    verdict: VERDICTS.find((v) => v.key === params.get("record")) ?? null,
    due: DEADLINES.find((d) => d.key === params.get("due")) ?? null,
    /** A day ("2026-12-01"), or nothing. */
    since: asDay(params.get("since")),
    setVerdict: (key: string | null) => set("record", key),
    setDue: (key: string | null) => set("due", key),
    setSince: (day: string | null) => set("since", day),
    showAll: () =>
      setParams((p) => {
        for (const key of FILTERS) p.delete(key)
        return p
      }, { replace: true }),
  }
}
