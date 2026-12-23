import { useContext, useRef } from "react"
import { useReducedMotion } from "motion/react"

import { PromiseSheet } from "@/components/promise/promise-sheet"
import { PromiseStory } from "@/components/promise/promise-story"
import { useReadAlong } from "@/hooks/use-read-along"
import { useShortcut } from "@/hooks/use-shortcut"
import type { CityPromise } from "@/lib/promises"
import { useGo, type Lifted } from "@/lib/site-navigation"
import { StrategyMapContext } from "@/lib/strategy-map"
import { sourcesOf } from "@/lib/trail"

type Props = {
  promise: CityPromise
  /** The addresses of the list it was opened from and of its neighbours there. */
  list: string
  previous: string | undefined
  next: string | undefined
  documents: Record<string, string>
  lifted?: Lifted
  /** Where the sentence stands on its page isn't known yet. */
  mapComing: boolean
}

/** One promise: the page it stands on to the left, its story to the right. */
export function PromisePage({ promise, list, previous, next, documents, lifted, mapComing }: Props) {
  const still = useReducedMotion()
  const map = useContext(StrategyMapContext)
  const sheet = useRef<HTMLDivElement>(null)
  const reading = useReadAlong(promise, sheet)
  const documentId = promise.mention.document_id
  const go = useGo()
  useShortcut("left", () => go(previous!), !!previous)
  useShortcut("right", () => go(next!), !!next)
  useShortcut("esc", () => go(list))

  return (
    <div className="mx-auto grid max-w-[93.75rem] grid-cols-[minmax(0,1fr)_minmax(25rem,32.5rem)] gap-16 pr-14 narrow:block narrow:pr-0 print:block">
      <PromiseSheet
        promise={promise}
        proof={sourcesOf(promise.row).proof.length}
        lifted={lifted}
        coming={mapComing}
        pages={map?.document_id === documentId ? map.pages : undefined}
        sheetRef={sheet}
      />
      <PromiseStory promise={promise} list={list} previous={previous} next={next} pdf={documents[documentId]} lookAt={still ? undefined : reading} />
    </div>
  )
}
