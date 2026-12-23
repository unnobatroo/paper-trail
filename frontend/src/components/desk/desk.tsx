import { useMemo, useRef, useState } from "react"

import { useMeta } from "@/api/hooks"
import { DeskSheet } from "@/components/desk/desk-sheet"
import type { DeskProps } from "@/components/desk/desk-thing"
import { DeskObject } from "@/components/desk/desk-object"
import { Pen } from "@/components/desk/pen"
import { Question } from "@/components/desk/question"
import { TopicNote } from "@/components/desk/topic-note"
import { NOTE_SPOTS, OBJECT_SPOTS, SHEET_SPOTS, chooseForDesk } from "@/lib/desk"
import type { CityPromise } from "@/lib/promises"

type Props = {
  /** Undefined while they load. */
  promises: CityPromise[] | undefined
  /** The ones that match what is typed; undefined while nothing is. */
  found: CityPromise[] | undefined
  /** The visitor comes back from a promise, to the desk as it was. */
  settled: boolean
  text: string
  onText: (text: string) => void
  onSearch: () => void
}

/** The front page's desk: the question in the middle, and around it pages and notes that lead further, and what lies on a desk. */
export function Desk({ promises, found, settled, text, onText, onSearch }: Props) {
  const desk = useRef<HTMLDivElement>(null)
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
    over: over === key ? "this" : over !== null || matches === false ? "other" : matches ? "match" : null,
    onOver: (on) => setOver((now) => (on ? key : now === key ? null : now)),
  })

  return (
    <div ref={desk} className="relative h-dvh min-h-170 overflow-clip narrow:min-h-160">
      {sheets.map((promise, i) => (
        <DeskSheet key={promise.id} promise={promise} spot={SHEET_SPOTS[i]} {...thing(`sheet ${promise.id}`, i, found?.includes(promise))} />
      ))}
      {notes.map(({ spot, topic }, i) => (
        <TopicNote key={topic.code} topic={topic} spot={spot} {...thing(`note ${topic.code}`, SHEET_SPOTS.length + i, found?.some((p) => p.topic === topic.code))} />
      ))}
      {OBJECT_SPOTS.map((spot, i) => (
        <DeskObject key={spot.picture} spot={spot} {...thing(spot.picture, SHEET_SPOTS.length + NOTE_SPOTS.length + i)} />
      ))}
      <Question text={text} onText={onText} onSearch={onSearch} total={promises?.length} />
      <Pen desk={desk} />
    </div>
  )
}
