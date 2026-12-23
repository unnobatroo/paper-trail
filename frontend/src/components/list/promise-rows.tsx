import { memo, useRef } from "react"
import { AnimatePresence, motion } from "motion/react"

import { PromiseRow } from "@/components/list/promise-row"
import { useMarkedWords } from "@/hooks/use-marked-words"
import { promisePath } from "@/lib/address"
import type { CityPromise } from "@/lib/promises"

/** Rows further down change places without anyone seeing it, so they don't travel there. */
const TRAVELLING = 14
const ARRIVING = 10

type Props = { found: CityPromise[]; words: Set<string>; settled: boolean; search: string }

/** The rows of the list. There are hundreds, so they are left alone until what is found has changed. */
export const PromiseRows = memo(function PromiseRows({ found, words, settled, search }: Props) {
  const list = useRef<HTMLOListElement>(null)
  useMarkedWords(list, words, found)
  return (
    <ol ref={list} className="grid gap-1">
      <AnimatePresence mode="popLayout" initial={!settled}>
        {found.map((p, i) => (
          <motion.li
            key={p.id}
            layout={i < TRAVELLING ? "position" : false}
            initial={{ opacity: 0, y: i < ARRIVING ? 34 : 0 }}
            animate={{ opacity: 1, y: 0, transition: { type: "spring", stiffness: 380, damping: 32, delay: Math.min(i, ARRIVING - 1) * 0.028 } }}
            exit={{ opacity: 0, transition: { duration: 0.08 } }}
            className="p-0.75 [contain-intrinsic-size:auto_7.625rem] [content-visibility:auto]"
          >
            <PromiseRow promise={p} to={`${promisePath(p.id)}${search}`} />
          </motion.li>
        ))}
      </AnimatePresence>
    </ol>
  )
})
