import { ArrowLeftIcon, CircleCheckIcon, CircleDashedIcon, CircleIcon, EyeIcon, FlagIcon, type LucideIcon } from "lucide-react"

import { SiteLink } from "@/components/site/site-link"
import { TopicList } from "@/components/topic-list"
import type { CityPromise } from "@/lib/promises"
import { CONTRACT_CHANGED, resultWording, type Result } from "@/lib/results"
import type { TopicGroup } from "@/lib/rows"
import { useGo } from "@/lib/site-navigation"

const MARKS: Record<Result, { icon: LucideIcon; color: string }> = {
  done: { icon: CircleCheckIcon, color: "text-(--jade-11)" },
  progress: { icon: CircleCheckIcon, color: "text-(--jade-11)" },
  reported: { icon: FlagIcon, color: "text-(--sky-11)" },
  review: { icon: EyeIcon, color: "text-(--amber-11)" },
  gap: { icon: CircleIcon, color: "opacity-45" },
  unsearched: { icon: CircleDashedIcon, color: "opacity-45" },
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
        <p className="text-sm tabular-nums">{found.length} {found.length === 1 ? "promise" : "promises"}</p>
      </div>
      <div className="pane -mx-2 flex-1 overscroll-contain px-2 pt-1 pb-10 [mask:linear-gradient(#000_90%,transparent)]">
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
                const { icon: Icon, color } = MARKS[result]
                return { id: row.id, title, mark: <Icon className={color} aria-hidden="true" />, status: `${resultWording(result).label}${row.contract_changed ? `. ${CONTRACT_CHANGED}` : ""}` }
              }),
            }))}
          />
        )}
      </div>
    </nav>
  )
}
