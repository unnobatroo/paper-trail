import { useState, type ReactNode } from "react"

import { useMeta } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { FoldingList } from "@/components/folding-list"
import { Tooltip, TooltipContent, TooltipTrigger, createTooltipHandle } from "@/components/ui/tooltip"
import { inApp } from "@/lib/in-app"
import { useKeptInView } from "@/hooks/use-kept-in-view"
import { NO_TOPIC, type Topic } from "@/lib/filters"
import { topicLook } from "@/lib/topics"
import { cn } from "@/lib/utils"

type Entry = {
  id: number
  title: string
  /** A reading aid before a title in another language. */
  english?: string
  /** Its own words, under the title. */
  quote?: string
  /** What stands before it and is pressed on its own: the box to tick. */
  box?: ReactNode
  mark?: ReactNode
  /** What its circle shows, in words. */
  status?: string
  /** Dealt with: it stays in its place, muted. */
  muted?: boolean
  aside?: ReactNode
}

export type TopicEntries = { topic: Topic; count: ReactNode; entries: Entry[] }

type Props = {
  label: string
  groups: TopicEntries[]
  /** The entry on show beside the list. */
  openId: number | null
  onOpen: (id: number) => void
  /** The entries are links to these addresses. */
  hrefOf?: (id: number) => string
  /** Only the topic of the open entry is unfolded at first. */
  oneTopic?: boolean
}

type Title = Pick<Entry, "title" | "status">

/** Promises by topic, one line each unless they are quoted, under headers that stay in sight and can be folded. */
export function TopicList({ label, groups, openId, onOpen, hrefOf, oneTopic = false }: Props) {
  const hasTopics = !!useMeta().data?.topics.length
  const openTopic = groups.find((g) => g.entries.some((e) => e.id === openId))?.topic.code
  const [titles] = useState(() => createTooltipHandle<Title>())

  const card = (entries: Entry[]) => (
    <ul className="rounded-[calc(var(--radius-pill)+0.25rem)] bg-card p-1 shadow-card">
      {entries.map((entry) => <Row key={entry.id} entry={entry} open={entry.id === openId} titles={titles} onOpen={onOpen} href={hrefOf?.(entry.id)} />)}
    </ul>
  )

  return (
    <>
      {/* an older language profile knows no topics: then there is nothing to head */}
      {!hasTopics ? <div role="group" aria-label={label}>{card(groups.flatMap((g) => g.entries))}</div> : (
        <FoldingList
          label={label}
          openId={openId}
          openKey={openTopic}
          folded={oneTopic ? groups.map((g) => g.topic.code).filter((code) => code !== (openTopic ?? groups[0].topic.code)) : []}
          groups={groups.map(({ topic, count, entries }) => {
            const { icon, color } = topicLook(topic.code)
            return { key: topic.code, label: topic.label, icon, color: topic.code === NO_TOPIC.code ? undefined : color, count, children: card(entries) }
          })}
        />
      )}
      {/* one tooltip for every row */}
      <Tooltip handle={titles}>{({ payload }) => <TooltipContent side="right"><SourceText>{payload?.title}</SourceText>{payload?.status && <span className="mt-1 text-sm opacity-75">{payload.status}</span>}</TooltipContent>}</Tooltip>
    </>
  )
}

type RowProps = { entry: Entry; open: boolean; titles: ReturnType<typeof createTooltipHandle<Title>>; onOpen: (id: number) => void; href?: string }

function Row({ entry: { id, title, english, quote, box, mark, status, muted, aside }, open, titles, onOpen, href }: RowProps) {
  const row = useKeptInView<HTMLLIElement>(open)
  return (
    // the margins are what the topic's header and the end of the list cover
    <li ref={row} className="flex scroll-mt-12 scroll-mb-20 items-start">
      {box && <div className="flex h-10 w-7.5 shrink-0 items-center justify-center pointer-coarse:h-11 pointer-coarse:w-9">{box}</div>}
      <TooltipTrigger
        handle={titles}
        payload={{ title, status }}
        render={href ? <a href={href} /> : undefined}
        delay={500}
        onClick={href ? inApp(() => onOpen(id)) : () => onOpen(id)}
        aria-current={open ? (href ? "page" : "true") : undefined}
        aria-description={quote}
        data-cursor={open ? "" : undefined}
        // relative: hidden words would otherwise lie outside the pane and make the page longer
        className={cn(
          "relative flex min-h-10 min-w-0 flex-1 items-center gap-2.5 rounded-pill px-3 text-left tracking-[-0.01em] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary pointer-coarse:min-h-11 [&_svg]:size-4.5 [&_svg]:shrink-0",
          muted && "text-muted-foreground",
          open ? "picked font-bold" : "hover:shadow-[0_0_0_1px_var(--sand-9)]",
        )}
      >
        {mark}
        <span className={cn("min-w-0 flex-1", quote && "py-2")}>
          <span className="block truncate">{english && `${english} · `}<SourceText>{title}</SourceText></span>
          {quote && <span className="mt-0.5 line-clamp-2 font-source text-base leading-snug font-normal opacity-75" aria-hidden="true"><SourceText>{quote}</SourceText></span>}
        </span>
        {status && <span className="sr-only">, {status}</span>}
        {aside}
      </TooltipTrigger>
    </li>
  )
}
