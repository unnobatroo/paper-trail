import { FilterPill } from "@/components/filter-pill"
import { ResultMark } from "@/components/list/result-mark"
import { RESULTS, type Result } from "@/lib/results"

type Props = {
  /** How many promises each result would leave, with the search and the other filters. */
  counts: Partial<Record<Result, number>>
  /** The ones picked; none means all. */
  results: string[]
  onResults: (results: string[]) => void
  className?: string
}

/** Narrows the promises to some results, from inside their search. */
export const ResultFilter = ({ counts, results, onResults, className }: Props) => (
  <FilterPill
    label="Filter by result"
    noun="results"
    choices={RESULTS.map(({ key, label }) => ({ value: key, label, icon: <ResultMark result={key} />, count: counts[key] ?? 0 }))}
    picked={results}
    onPick={onResults}
    className={className}
  />
)
