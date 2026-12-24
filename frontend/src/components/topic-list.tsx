import { useEffect, useState, type CSSProperties, type ReactNode } from "react"

import { useMeta } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { Tooltip, TooltipContent, TooltipTrigger, createTooltipHandle } from "@/components/ui/tooltip"
import { inApp } from "@/lib/in-app"
import { useKeptInView } from "@/hooks/use-kept-in-view"
import { NO_TOPIC, type Topic } from "@/lib/filters"
import { topicLook } from "@/lib/topics"
import { cn } from "@/lib/utils"

type Entry = {
  id: number
  title: string
  mark: ReactNode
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

/** Promises by topic, one line each, under headers that stay in sight and can be folded. */
export function TopicList({ label, groups, openId, onOpen, hrefOf, oneTopic = false }: Props) {
  const hasTopics = !!useMeta().data?.topics.length
  const openTopic = groups.find((g) => g.entries.some((e) => e.id === openId))?.topic.code
  const [folded, setFolded] = useState<string[]>(() => (oneTopic ? groups.map((g) => g.topic.code).filter((code) => code !== (openTopic ?? groups[0].topic.code)) : []))
  const [titles] = useState(() => createTooltipHandle<Title>())

  // what is opened with the keyboard is never left in a folded topic
  useEffect(() => {
    setFolded((codes) => (openTopic && codes.includes(openTopic) ? codes.filter((c) => c !== openTopic) : codes))
  }, [openId, openTopic])

  const card = (entries: Entry[]) => (
    <ul className="rounded-xl bg-card p-1 shadow-card">
      {entries.map((entry) => <Row key={entry.id} entry={entry} open={entry.id === openId} titles={titles} onOpen={onOpen} href={hrefOf?.(entry.id)} />)}
    </ul>
  )

  return (
    <>
      {/* an older language profile knows no topics: then there is nothing to head */}
      {!hasTopics ? <div role="group" aria-label={label}>{card(groups.flatMap((g) => g.entries))}</div> : <Accordion
        multiple
        aria-label={label}
        className="gap-3.5"
        value={groups.map((g) => g.topic.code).filter((code) => !folded.includes(code))}
        onValueChange={(open) => setFolded(groups.map((g) => g.topic.code).filter((code) => !open.includes(code)))}
      >
        {groups.map(({ topic, count, entries }) => {
          const { icon: Icon, color } = topicLook(topic.code)
          return (
            <AccordionItem key={topic.code} value={topic.code} className="border-none *:[h2]:sticky *:[h2]:top-0 *:[h2]:z-1">
              <AccordionTrigger
                heading="h2"
                style={{ "--note": color } as CSSProperties}
                className={cn(
                  "h-10 items-center gap-2.25 rounded-xl px-3 py-0 text-[0.9375rem] font-[620] hover:no-underline pointer-coarse:h-11 **:data-[slot=accordion-trigger-icon]:ml-0 **:data-[slot=accordion-trigger-icon]:text-current",
                  topic.code === NO_TOPIC.code ? "bg-soft" : "light note-paper",
                )}
              >
                <Icon className="size-4.5 shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{topic.label}</span>
                <span className="text-sm font-[560] tabular-nums">{count}</span>
              </AccordionTrigger>
              {/* folds at once: a list that grows and shrinks moves what is being read */}
              <AccordionContent style={{ animation: "none", overflow: "visible" }} className="h-auto pt-1.5 pb-0 [&_a]:no-underline">
                {card(entries)}
              </AccordionContent>
            </AccordionItem>
          )
        })}
      </Accordion>}
      {/* one tooltip for every row */}
      <Tooltip handle={titles}>{({ payload }) => <TooltipContent side="right"><SourceText>{payload?.title}</SourceText>{payload?.status && <span className="mt-1 text-sm opacity-75">{payload.status}</span>}</TooltipContent>}</Tooltip>
    </>
  )
}

type RowProps = { entry: Entry; open: boolean; titles: ReturnType<typeof createTooltipHandle<Title>>; onOpen: (id: number) => void; href?: string }

function Row({ entry: { id, title, mark, status, muted, aside }, open, titles, onOpen, href }: RowProps) {
  const row = useKeptInView<HTMLLIElement>(open)
  return (
    // the margins are what the topic's header and the end of the list cover
    <li ref={row} className="scroll-mt-12 scroll-mb-20">
      <TooltipTrigger
        handle={titles}
        payload={{ title, status }}
        render={href ? <a href={href} /> : undefined}
        delay={500}
        onClick={href ? inApp(() => onOpen(id)) : () => onOpen(id)}
        aria-current={open ? (href ? "page" : "true") : undefined}
        data-cursor={open ? "" : undefined}
        // relative: hidden words would otherwise lie outside the pane and make the page longer
        className={cn(
          "relative flex h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left tracking-[-0.01em] outline-none hover:bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary pointer-coarse:h-11 [&_svg]:size-4.5 [&_svg]:shrink-0",
          muted && "text-muted-foreground",
          open && "light bg-mark font-[600] text-ink hover:bg-mark",
        )}
      >
        {mark}
        <span className="min-w-0 flex-1 truncate"><SourceText>{title}</SourceText></span>
        {status && <span className="sr-only">, {status}</span>}
        {aside}
      </TooltipTrigger>
    </li>
  )
}
