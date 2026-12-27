import { useMemo, useRef, useState, type CSSProperties } from "react"
import { useMediaQuery } from "@uidotdev/usehooks"
import { motion } from "motion/react"

import { useMeta } from "@/api/hooks"
import { DeskSheet } from "@/components/desk/desk-sheet"
import type { DeskProps } from "@/components/desk/desk-thing"
import { DeskObject } from "@/components/desk/desk-object"
import { Pen } from "@/components/desk/pen"
import { Question } from "@/components/desk/question"
import { TopicNote } from "@/components/desk/topic-note"
import { ResultFilter } from "@/components/list/result-filter"
import { BIG } from "@/components/site/search-bar"
import { useScrolled } from "@/hooks/use-scrolled"
import { NOTE_SPOTS, OBJECT_SPOTS, SHEET_SPOTS, chooseForDesk } from "@/lib/desk"
import type { CityPromise } from "@/lib/promises"
import type { Result } from "@/lib/results"
import { cn } from "@/lib/utils"

type Props = {
  /** Undefined while they load. */
  promises: CityPromise[] | undefined
  /** The ones that match what is typed; undefined while nothing is. */
  found: CityPromise[] | undefined
  /** The visitor comes back from a promise, to the desk as it was. */
  settled: boolean
  text: string
  onText: (text: string) => void
  onSearch: (results: string[]) => void
  /** How many promises each result has among what is typed. */
  counts: Partial<Record<Result, number>>
}

/** The front page's desk: the question in the middle, and around it pages and notes that lead further, and what lies on a desk. */
export function Desk({ promises, found, settled, text, onText, counts, onSearch }: Props) {
  const desk = useRef<HTMLDivElement>(null)
  const away = useScrolled(desk, "0 0", "1 0.1", 0)
  // a phone's long desk only scrolls by: nothing on it has to be worked out anew for each step
  const narrow = useMediaQuery("(width <= 56.25rem)")
  // picked here, and taken along to the list
  const [results, setResults] = useState<string[]>([])
  const [over, setOver] = useState<string | null>(null)
  const topics = useMeta().data?.topics

  const sheets = useMemo(() => chooseForDesk(promises ?? [], SHEET_SPOTS.length), [promises])
  // only topics that lead to something
  const notes = NOTE_SPOTS.flatMap((spot) => {
    const topic = topics?.find((t) => t.code === spot.topic)
    return topic && promises?.some((p) => p.topic === topic.code) ? [{ spot, topic }] : []
  })

  const thing = (key: string, order: number, matches?: boolean): DeskProps => ({
    desk,
    order,
    settled,
    over: over === key ? "this" : matches ? "match" : null,
    onOver: (on) => setOver((now) => (on ? key : now === key ? null : now)),
  })

  return (
    <motion.div ref={desk} style={narrow ? undefined : { "--away": away } as CSSProperties} className="relative mx-auto h-dvh min-h-170 w-full max-w-[120rem] overflow-y-clip narrow:overflow-clip narrow:h-380 tiny:h-auto tiny:min-h-0">
      {sheets.map((promise, i) => (
        <DeskSheet key={promise.id} promise={promise} spot={SHEET_SPOTS[i]} {...thing(`sheet ${promise.id}`, i, found?.includes(promise))} />
      ))}
      {notes.map(({ spot, topic }, i) => (
        <TopicNote key={topic.code} topic={topic} spot={spot} {...thing(`note ${topic.code}`, SHEET_SPOTS.length + i, found?.some((p) => p.topic === topic.code))} />
      ))}
      {OBJECT_SPOTS.map((spot, i) => (
        <DeskObject key={spot.name} spot={spot} {...thing(spot.name, SHEET_SPOTS.length + NOTE_SPOTS.length + i)} />
      ))}
      <Question text={text} onText={onText} onSearch={() => onSearch(results)} filter={<ResultFilter counts={counts} results={results} onResults={setResults} className={cn(BIG, "narrow:hidden")} />} total={promises?.length} />
      <Pen desk={desk} />
    </motion.div>
  )
}
