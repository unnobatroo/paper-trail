import { ArrowLeftIcon } from "lucide-react"

import { SiteLink } from "@/components/site/site-link"
import { TopicList } from "@/components/topic-list"
import { counted } from "@/lib/labels"
import type { CityPromise } from "@/lib/promises"
import { CONTRACT_CHANGED, resultWording, type Result } from "@/lib/results"
import type { TopicGroup } from "@/lib/rows"
import { useGo } from "@/lib/site-navigation"

const COLOR: Record<Result, string> = {
  done: "text-(--jade-11)",
  progress: "text-(--jade-11)",
  reported: "text-(--sky-11)",
  review: "text-(--amber-11)",
  gap: "opacity-45",
  unsearched: "opacity-45",
}

type Props = {
  /** The list the visitor came from. */
  found: CityPromise[]
  /** The same promises, in the order they are shown here and the arrows go through them. */
  groups: TopicGroup[]
  openId: number
  /** The address of the list itself, and of a promise in it. */
  list: string
  addressOf: (id: number) => string
}

/** The other promises beside the open one. */
export function PromiseNav({ found, groups, openId, list, addressOf }: Props) {
  const go = useGo()
  const byId = new Map(found.map((p) => [p.id, p]))
  return (
    <nav aria-label="Promises in this list" className="sticky top-18 hidden h-[calc(100dvh-5.5rem)] min-w-0 flex-col gap-1.5 xl:flex print:hidden">
      <div className="flex min-h-9.5 items-center justify-between px-1 text-[0.9375rem] text-muted-foreground">
        <SiteLink to={list} className="flex min-h-11 items-center gap-1.75 hover:text-foreground"><ArrowLeftIcon className="size-4.5" aria-hidden="true" />All promises</SiteLink>
        <p className="text-sm tabular-nums">{counted(found.length, "promise")}</p>
      </div>
      <div className="-mx-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pt-1 pb-10 [mask:linear-gradient(#000_90%,transparent)]">
        {groups.length > 0 && (
          <TopicList
            label="Promises by topic"
            oneTopic
            openId={openId}
            onOpen={(id) => go(addressOf(id))}
            hrefOf={addressOf}
            groups={groups.map(({ topic, rows }) => ({
              topic,
              count: <>{rows.length}<span className="sr-only"> {rows.length === 1 ? "promise" : "promises"}</span></>,
              entries: rows.map((row) => {
                const { title, result } = byId.get(row.id)!
                const { icon: Icon, label } = resultWording(result)
                return { id: row.id, title, mark: <Icon className={COLOR[result]} aria-hidden="true" />, status: `${label}${row.contract_changed ? `. ${CONTRACT_CHANGED}` : ""}` }
              }),
            }))}
          />
        )}
      </div>
    </nav>
  )
}
