import { useRef } from "react"
import { XIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { DownloadCsv } from "@/components/list/download-csv"
import { PromiseRows } from "@/components/list/promise-rows"
import { ResultFilter } from "@/components/list/result-filter"
import { FilterTabs } from "@/components/list/filter-tabs"
import { Highlight } from "@/components/site/highlight"
import { Notice } from "@/components/site/notice"
import { BIG, SearchBar } from "@/components/site/search-bar"
import { Button } from "@/components/ui/button"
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
}

/** Every promise, or the ones a visitor looks for. */
export function PromiseList({ promises, found, words, settled, text, onText, filter, onTopics, onResults, counts, onShowAll, search, onOpenFirst }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const { data: meta } = useMeta()
  const topics = meta?.topics ?? []
  // the search, the topics and the results show in their own places; the rest only here
  const others = narrowedTo({ ...filter, results: [], topics: filter.topics.filter((f) => !topics.some((t) => t.code === f.code)) }, "")

  return (
    <div className={cn("mx-auto w-full max-w-[67.5rem] px-6 pt-21 narrow:px-3.5 narrow:pt-18", found.length ? "pb-25 narrow:pb-20" : "pb-4")}>
      <h1 tabIndex={-1} className="mt-6.5 mb-7.5 text-center text-[clamp(2.375rem,4.4vw,4rem)] leading-none font-[660] tracking-[-0.06em] outline-none narrow:mt-4 narrow:mb-5">Every <Highlight>promise</Highlight></h1>
      <div className="sticky top-16 z-15 before:absolute before:-inset-x-7.5 before:-top-5 before:-bottom-3.5 before:-z-1 before:bg-linear-to-b before:from-background before:from-86% before:to-background/0 narrow:before:-inset-x-3.5">
        <div className="mx-auto max-w-180">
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
        <FilterTabs label="Topic" choices={topics.map((t) => ({ ...t, ...topicLook(t.code) }))} picked={filter.topics.map((t) => t.code)} onPick={onTopics} />
      </div>

      <div className="mx-1 mt-6 mb-0.5 flex min-h-11 flex-wrap items-center gap-x-3 text-[0.9375rem] text-muted-foreground">
        <p role="status">
          {found.length === promises.length ? `All ${promises.length} promises` : counted(found.length, "promise")}
          {others && ` · ${others}`}
        </p>
        {others && <Button variant="link" className="px-0 text-[0.9375rem]" onClick={onShowAll}>Show all</Button>}
        {found.length > 0 && <DownloadCsv promises={found} topics={topics} />}
      </div>

      <PromiseRows found={found} words={words} settled={settled} search={search} />
      {!found.length && (promises.length ? (
        // in a wide window it starts beside the count, unless more is said there
        <Notice title="I can’t find that one." thing="glass" lost beside className={cn(!others && "lg:-mt-7")}>
          <p>The strategy is in {meta?.language_name || "the council’s own language"}, so try a topic above or a {meta?.language_name ? `${meta.language_name} ` : ""}word.</p>
          <Button variant="secondary" size="pill" onClick={onShowAll}>Show all promises</Button>
        </Notice>
      ) : (
        <Notice title="No promises here yet." thing="mug">
          <p>They appear once a person has confirmed what was read from the strategy.</p>
        </Notice>
      ))}
    </div>
  )
}
