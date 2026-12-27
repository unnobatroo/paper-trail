import { memo, useDeferredValue, useRef } from "react"
import { AnimatePresence, motion } from "motion/react"

import { PromiseRow } from "@/components/list/promise-row"
import { useMarkedWords } from "@/hooks/use-marked-words"
import { promisePath } from "@/lib/address"
import type { CityPromise } from "@/lib/promises"
import { LAND, NEXT } from "@/lib/motion"

/** Rows further down change places without anyone seeing it, so they don't travel there. */
const TRAVELLING = 14
const ARRIVING = 10

const ROW = "p-0.75 [contain-intrinsic-size:auto_7.25rem] narrow:[contain-intrinsic-size:auto_7.75rem] [content-visibility:auto]"

type Props = { found: CityPromise[]; words: Set<string>; settled: boolean; search: string }

/** The rows of the list. There are hundreds, so they are left alone until what is found has changed. */
export const PromiseRows = memo(function PromiseRows({ found, words, settled, search }: Props) {
  const list = useRef<HTMLOListElement>(null)
  // the rows out of sight follow a moment later, so that the page can be used at once
  const rest = useDeferredValue(found, []).slice(TRAVELLING)
  useMarkedWords(list, words, rest)
  const to = (p: CityPromise) => `${promisePath(p.id)}${search}`
  return (
    <ol
      ref={list}
      // as long as all its rows from the start, for Back to return to a place far down
      style={{ minHeight: `calc(${found.length} * var(--row))` }}
      className="-mx-0.75 grid grid-cols-1 content-start gap-1 [--row:7.875rem] narrow:[--row:8.375rem]"
    >
      <AnimatePresence mode="popLayout" initial={!settled}>
        {found.slice(0, TRAVELLING).map((p, i) => (
          <motion.li
            key={p.id}
            layout="position"
            initial={{ opacity: 0, y: i < ARRIVING ? 24 : 0 }}
            animate={{ opacity: 1, y: 0, transition: { ...LAND, delay: Math.min(i, ARRIVING - 1) * NEXT * 0.5 } }}
            exit={{ opacity: 0, transition: { duration: 0.15 } }}
            className={ROW}
          >
            <PromiseRow promise={p} to={to(p)} />
          </motion.li>
        ))}
      </AnimatePresence>
      {rest.map((p) => <li key={p.id} className={ROW}><PromiseRow promise={p} to={to(p)} /></li>)}
    </ol>
  )
})
