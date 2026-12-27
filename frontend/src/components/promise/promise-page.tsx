import { useContext, useRef, useState, type ReactNode } from "react"
import { useReducedMotionConfig } from "motion/react"

import { PromiseNav } from "@/components/promise/promise-nav"
import { PromiseSheet } from "@/components/promise/promise-sheet"
import { PromiseStory } from "@/components/promise/promise-story"
import { useReadAlong } from "@/hooks/use-read-along"
import { useShortcut } from "@/hooks/use-shortcut"
import type { CityPromise } from "@/lib/promises"
import type { TopicGroup } from "@/lib/rows"
import { useGo, type Lifted } from "@/lib/site-navigation"
import { StrategyMapContext } from "@/lib/strategy-map"

type Props = {
  promise: CityPromise
  /** The list it was opened from, and the same promises by topic, the order they are gone through. */
  found: CityPromise[]
  groups: TopicGroup[]
  /** The address of that list, and of a promise in it. */
  list: string
  addressOf: (id: number) => string
  /** The search that list was found with, to change it from here. */
  text: string
  onText: (text: string) => void
  narrowed: boolean
  filter: ReactNode
  documents: Record<string, string>
  lifted?: Lifted
  /** Where the sentence stands on its page isn't known yet. */
  mapComing: boolean
}

/** One promise: the page it stands on, its story to the right, and, where there is room, the others to the left. */
export function PromisePage({ promise, found, groups, list, addressOf, text, onText, narrowed, filter, documents, lifted, mapComing }: Props) {
  const still = useReducedMotionConfig()
  const map = useContext(StrategyMapContext)
  const sheet = useRef<HTMLDivElement>(null)
  const reading = useReadAlong(promise, sheet)
  const documentId = promise.mention.document_id
  const go = useGo()
  const order = groups.flatMap((g) => g.rows)
  const at = order.findIndex((row) => row.id === promise.id)
  const neighbour = (step: number) => (at >= 0 && order[at + step] ? addressOf(order[at + step].id) : undefined)
  const previous = neighbour(-1)
  const next = neighbour(1)
  // back in the list, the page comes from the other side
  const [turn, setTurn] = useState({ at, back: false })
  if (turn.at !== at) setTurn({ at, back: at < turn.at })
  useShortcut("left", () => go(previous!), !!previous)
  useShortcut("right", () => go(next!), !!next)
  useShortcut("esc", () => go(list, { back: true }))

  return (
    <div className="mx-auto grid w-full max-w-[118rem] grid-cols-[minmax(0,1.25fr)_minmax(24rem,1fr)] items-start gap-7 px-4.5 pt-24 pb-7 roomy:h-full roomy:grid-rows-[minmax(0,1fr)] roomy:items-stretch roomy:gap-5 roomy:pt-19 roomy:pb-4.5 xl:grid-cols-[minmax(16rem,21rem)_minmax(0,1.25fr)_minmax(24rem,1fr)] narrow:block narrow:p-0 print:block">
      <PromiseNav found={found} groups={groups} openId={promise.id} list={list} addressOf={addressOf} text={text} onText={onText} narrowed={narrowed} filter={filter} />
      <PromiseSheet
        promise={promise}
        lifted={lifted}
        coming={mapComing}
        back={turn.back}
        pages={map?.document_id === documentId ? map.pages : undefined}
        sheetRef={sheet}
      />
      <PromiseStory promise={promise} list={list} previous={previous} next={next} pdf={documents[documentId]} lookAt={still ? undefined : reading} />
    </div>
  )
}
