import { useRef, type ReactNode } from "react"
import { XIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { DownloadCsv } from "@/components/list/download-csv"
import { PromiseRows } from "@/components/list/promise-rows"
import { ResultFilter } from "@/components/list/result-filter"
import { FilterTabs } from "@/components/list/filter-tabs"
import { Highlight } from "@/components/site/highlight"
import { PageHeading } from "@/components/site/page-heading"
import { Notice } from "@/components/site/notice"
import { BIG, SearchBar } from "@/components/site/search-bar"
import { Button } from "@/components/ui/button"
import { useCanReview } from "@/lib/can-review"
import { narrowedTo, type ListFilter } from "@/lib/filters"
import { counted } from "@/lib/labels"
import type { CityPromise } from "@/lib/promises"
import type { Result } from "@/lib/results"
import { topicLook } from "@/lib/topics"
import { cn } from "@/lib/utils"

type Props = {
  promises: CityPromise[]
  /** The ones the search and the filters leave. */
  found: CityPromise[]
  /** The words the search found them by. */
  words: Set<string>
  /** The visitor comes back from a promise, to the list as it was. */
  settled: boolean
  text: string
  onText: (text: string) => void
  filter: ListFilter
  onTopics: (codes: string[]) => void
  onResults: (keys: string[]) => void
  /** How many promises each result would leave, with the search and the other filters. */
  counts: Partial<Record<Result, number>>
  onShowAll: () => void
  /** This search and these filters as they stand in the address, to come back to from a promise. */
  search: string
  onOpenFirst: () => void
  /** The way to what needs work, or to log in. */
  steps?: ReactNode
}

/** Every promise, or the ones a visitor looks for. */
export function PromiseList({ promises, found, words, settled, text, onText, filter, onTopics, onResults, counts, onShowAll, search, onOpenFirst, steps }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const canReview = useCanReview()
  const { data: meta } = useMeta()
  const topics = meta?.topics ?? []
  // the search, the topics and the results show in their own places; the rest only here
  const others = narrowedTo({ ...filter, results: [], topics: filter.topics.filter((f) => !topics.some((t) => t.code === f.code)) }, "")

  return (
    <div className={cn("mx-auto w-full max-w-[67.5rem] px-4.5 narrow:px-2.5", found.length ? "pb-25 narrow:pb-20" : "pb-4")}>
      <PageHeading title={<>Every <Highlight>promise</Highlight></>} />
      <div className="sticky top-16 z-15 mx-auto -mt-6.5 max-w-180 narrow:-mt-4.5">
        <SearchBar value={text} onChange={onText} onSubmit={onOpenFirst} inputRef={input}>
          {text && (
            <Button
              variant="secondary"
              size="icon-lg"
              aria-label="Clear"
              onClick={() => {
                onText("")
                input.current?.focus()
              }}
            >
              <XIcon />
            </Button>
          )}
          <ResultFilter counts={counts} results={filter.results.map((r) => r.key)} onResults={onResults} className={BIG} />
        </SearchBar>
      </div>
      {topics.length > 0 && <FilterTabs label="Topic" choices={topics.map((t) => ({ ...t, ...topicLook(t.code) }))} picked={filter.topics.map((t) => t.code)} onPick={onTopics} className="narrow:-mx-2.5 narrow:px-2.5" />}

      <div className="mt-6 mb-2 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 text-[0.9375rem] text-muted-foreground">
        {/* whoever is logged in reads the whole number in the steps */}
        <div className={cn("flex items-center gap-x-3", canReview && (found.length < promises.length || others ? "order-last basis-full" : "sr-only"))}>
        <p role="status">
          {found.length === promises.length ? `All ${promises.length} promises` : counted(found.length, "promise")}
          {others && ` · ${others}`}
        </p>
        {others && <Button variant="link" className="px-0 text-[0.9375rem]" onClick={onShowAll}>Show all</Button>}
        </div>
        {steps}
        {found.length > 0 && <DownloadCsv promises={found} topics={topics} />}
      </div>

      <PromiseRows found={found} words={words} settled={settled} search={search} />
      {!found.length && (promises.length ? (
        // in a wide window it starts beside the count, unless more is said there
        <Notice title="Nothing found." thing="glass" lost beside className={cn(!others && "lg:-mt-7")}>
          <p>The strategy is in {meta?.language_name || "the council’s own language"}, so try a topic above or a {meta?.language_name ? `${meta.language_name} ` : ""}word.</p>
          <Button variant="secondary" size="pill" onClick={onShowAll}>Show all promises</Button>
        </Notice>
      ) : (
        <Notice title="No promises here yet." thing="mug">
          <p>A person has to confirm them first.</p>
        </Notice>
      ))}
    </div>
  )
}
