import { useEffect, useRef, type ReactNode } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { ArrowLeftIcon } from "lucide-react"

import { ListSearch } from "@/components/list/list-search"
import { ResultMark } from "@/components/list/result-mark"
import { SiteLink } from "@/components/site/site-link"
import { TopicList } from "@/components/topic-list"
import { useShortcut } from "@/hooks/use-shortcut"
import { counted } from "@/lib/labels"
import type { CityPromise } from "@/lib/promises"
import { resultInWords } from "@/lib/results"
import type { TopicGroup } from "@/lib/rows"
import { useGo } from "@/lib/site-navigation"

type Props = {
  /** The list the visitor came from. */
  found: CityPromise[]
  /** The same promises, in the order they are shown here and the arrows go through them. */
  groups: TopicGroup[]
  openId: number
  /** The address of the list itself, and of a promise in it. */
  list: string
  addressOf: (id: number) => string
  text: string
  onText: (text: string) => void
  /** Whether words or results leave some promises out. */
  narrowed: boolean
  /** What else narrows the list, inside its search. */
  filter: ReactNode
}

/** Where there is room for it: Tailwind's xl. */
const SHOWN = "(width >= 80rem)"

/** The other promises beside the open one. */
export function PromiseNav({ found, groups, openId, list, addressOf, text, onText, narrowed, filter }: Props) {
  const go = useGo()
  const input = useRef<HTMLInputElement>(null)
  useShortcut("/", () => input.current!.focus(), useMediaQuery(SHOWN))
  const pane = useRef<HTMLDivElement>(null)
  // what is found is read from its start, wherever the open promise stands in it: after its row has come into view.
  // whoever arrives with a search sees that row
  const before = useRef({ text, narrowed })
  useEffect(() => {
    if (narrowed && (text !== before.current.text || !before.current.narrowed)) pane.current!.scrollTop = 0
    before.current = { text, narrowed }
  }, [text, narrowed])
  const byId = new Map(found.map((p) => [p.id, p]))
  return (
    <nav aria-label="Promises in this list" className="sticky top-24 hidden h-[calc(100dvh-7rem)] min-w-0 flex-col gap-1.5 xl:flex print:hidden">
      <div className="flex min-h-9.5 items-center justify-between px-1 text-[0.9375rem] text-muted-foreground">
        <SiteLink to={list} className="flex min-h-11 items-center gap-1.75 hover:text-foreground"><ArrowLeftIcon className="size-4.5" aria-hidden="true" />All promises</SiteLink>
        <p role="status" className="text-sm tabular-nums">{counted(found.length, "promise")}</p>
      </div>
      <ListSearch label="Search promises" value={text} onChange={onText} inputRef={input}>{filter}</ListSearch>
      {!groups.length && <p className="p-2.5 text-muted-foreground">No promise matches.</p>}
      {/* keyed: a narrowed list has every topic open */}
      <div ref={pane} key={narrowed ? "found" : "all"} className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 pb-10 [mask:linear-gradient(#000_90%,transparent)]">
        {groups.length > 0 && (
          <TopicList
            label="Promises by topic"
            oneTopic={!narrowed}
            openId={openId}
            onOpen={(id) => go(addressOf(id))}
            hrefOf={addressOf}
            groups={groups.map(({ topic, rows }) => ({
              topic,
              count: <>{rows.length}<span className="sr-only"> {rows.length === 1 ? "promise" : "promises"}</span></>,
              entries: rows.map((row) => {
                const { title, result } = byId.get(row.id)!
                return { id: row.id, title, mark: <ResultMark result={result} />, status: resultInWords(result, row.contract_changed) }
              }),
            }))}
          />
        )}
      </div>
    </nav>
  )
}
