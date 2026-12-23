import { useRef } from "react"
import { AnimatePresence, motion } from "motion/react"
import { DownloadIcon, XIcon } from "lucide-react"

import glass from "@/assets/objects/glass.webp"
import mug from "@/assets/objects/mug.webp"
import { useMeta } from "@/api/hooks"
import { PromiseRow } from "@/components/list/promise-row"
import { TopicTabs } from "@/components/list/topic-tabs"
import { Highlight } from "@/components/site/highlight"
import { Notice } from "@/components/site/notice"
import { SearchBar } from "@/components/site/search-bar"
import { Button } from "@/components/ui/button"
import { narrowedTo, type ListFilter } from "@/lib/filters"
import type { CityPromise } from "@/lib/promises"
import { download, promisesCsv } from "@/lib/reuse"

/** Rows further down change places without anyone seeing it, so they don't travel there. */
const TRAVELLING = 14
const ARRIVING = 10

type Props = {
  promises: CityPromise[]
  /** The ones the search and the filters leave. */
  found: CityPromise[]
  text: string
  onText: (text: string) => void
  filter: ListFilter
  onTopic: (code: string | null) => void
  onShowAll: () => void
  /** The address of a promise, with this search and these filters to come back to. */
  addressOf: (p: CityPromise) => string
  onOpenFirst: () => void
}

/** Every promise, or the ones a visitor looks for. */
export function PromiseList({ promises, found, text, onText, filter, onTopic, onShowAll, addressOf, onOpenFirst }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const { data: meta } = useMeta()
  // the search and the topic show in their own places; the rest only here
  const others = narrowedTo({ ...filter, topic: filter.topic && meta?.topics.some((t) => t.code === filter.topic?.code) ? null : filter.topic }, "")

  return (
    <div className="mx-auto max-w-[67.5rem] px-6 pt-21 pb-25 narrow:px-3.5 narrow:pt-18 narrow:pb-20">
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
          </SearchBar>
        </div>
        <TopicTabs value={filter.topic?.code ?? null} onChange={onTopic} />
      </div>

      <div className="mx-1 mt-6 mb-0.5 flex min-h-11 flex-wrap items-center gap-x-3 text-[0.9375rem] text-muted-foreground">
        <p role="status">
          {found.length === promises.length ? `All ${promises.length} promises` : `${found.length} ${found.length === 1 ? "promise" : "promises"}`}
          {others && ` · ${others}`}
        </p>
        {others && <Button variant="link" className="px-0 text-[0.9375rem]" onClick={onShowAll}>Show all</Button>}
        {found.length > 0 && (
          <Button
            variant="ghost"
            className="ml-auto text-[0.9375rem] font-medium pointer-coarse:h-11"
            onClick={async () => download("paper-trail.csv", await promisesCsv(found.map((p) => p.row), meta?.topics ?? []), "text/csv")}
          >
            <DownloadIcon aria-hidden="true" />
            Download CSV
          </Button>
        )}
      </div>

      <ol className="grid gap-1">
        <AnimatePresence mode="popLayout">
          {found.map((p, i) => (
            <motion.li
              key={p.id}
              layout={i < TRAVELLING ? "position" : false}
              initial={{ opacity: 0, y: i < ARRIVING ? 34 : 0 }}
              animate={{ opacity: 1, y: 0, transition: { type: "spring", stiffness: 380, damping: 32, delay: Math.min(i, ARRIVING - 1) * 0.028 } }}
              exit={{ opacity: 0, transition: { duration: 0.08 } }}
              className="p-0.75 [contain-intrinsic-size:auto_7.625rem] [content-visibility:auto]"
            >
              <PromiseRow promise={p} to={addressOf(p)} />
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
      {!found.length && (promises.length ? (
        <Notice title="I can’t find that one." picture={glass} lost>
          <p>The strategy is in {meta?.language_name || "the city’s own language"}, so try a topic above or a {meta?.language_name ? `${meta.language_name} ` : ""}word.</p>
          <Button variant="secondary" size="pill" onClick={onShowAll}>Show all promises</Button>
        </Notice>
      ) : (
        <Notice title="No promises here yet." picture={mug}>
          <p>They appear once a person has confirmed what was read from the strategy.</p>
        </Notice>
      ))}
    </div>
  )
}
