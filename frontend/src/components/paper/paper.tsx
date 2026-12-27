import { useContext, useState, type ReactNode } from "react"
import { motion } from "motion/react"

import { pageImage, smallPage } from "@/lib/pages"
import type { CityPromise, QuoteLine } from "@/lib/promises"
import { StrategyMapContext } from "@/lib/strategy-map"
import { penOf } from "@/lib/topics"

/** A marker being drawn along the sentence, the way a hand would do it. */
export type Stroke = {
  /** False lifts the ink off again. */
  drawn: boolean
  /** It is drawn as soon as the page appears; otherwise the page may appear with it. */
  fresh?: boolean
  /** In seconds. */
  delay: number
  duration: number
}

/** What a page is drawn from. */
export type MarkedPage = Pick<CityPromise, "mention" | "page" | "lines"> & { topic?: string | null }

type Props = {
  promise: MarkedPage
  /** Load the page's own picture: for a page large enough to read. */
  large?: boolean
  /** Told how tall that picture is for its width, once it has come. */
  onShape?: (tall: number) => void
  /** Without one the sentence is simply marked. */
  stroke?: Stroke
  children?: ReactNode
}

/** One page of the strategy with a promise's sentence marked. It fills the element it stands in, which has the page's shape. */
export function Paper({ promise, large = false, onShape, stroke, children }: Props) {
  const map = useContext(StrategyMapContext)
  return (
    <>
      {map?.document_id === promise.mention.document_id && <span aria-hidden="true" className="absolute inset-0 rounded-[inherit] brightness-(--paper-light)" style={smallPage(map, promise.page)} />}
      {large && <LargePage key={promise.page} promise={promise} onShape={onShape} />}
      <Strokes lines={promise.lines} stroke={stroke} topic={promise.topic} />
      {children}
    </>
  )
}

/** The page's own picture over the small one, once it has come. */
function LargePage({ promise, onShape }: Pick<Props, "promise" | "onShape">) {
  const [broken, setBroken] = useState(false)
  if (broken) return null
  return (
    <img
      src={pageImage(promise.mention.document_id, promise.page)}
      alt={`Page ${promise.page} of the strategy`}
      draggable={false}
      onLoad={(e) => onShape?.(e.currentTarget.naturalHeight / e.currentTarget.naturalWidth)}
      onError={() => setBroken(true)}
      // while it loads its alt text would lie over the small picture
      className="absolute inset-0 size-full rounded-[inherit] text-transparent brightness-(--paper-light) select-none"
    />
  )
}

const INK = "absolute origin-left bg-[var(--pen,var(--mark))] keep-color"

/** A marker covers a little more than the letters. */
const inkOver = ({ x, y, w, h }: QuoteLine) => ({
  left: `${(x - 0.006) * 100}%`,
  top: `${(y - 0.0022) * 100}%`,
  width: `${(w + 0.012) * 100}%`,
  height: `${(h + 0.0045) * 100}%`,
})

const SHORTEST_LINE = 0.09 // seconds

/**
 * The lines of a sentence, marked one after the other. They lie on whatever is shaped like the page, and are
 * blended with it as one: where two lines touch, the ink is no darker.
 */
export function Strokes({ lines, stroke, topic }: { lines: QuoteLine[]; stroke?: Stroke; topic?: string | null }) {
  const total = lines.reduce((sum, line) => sum + line.w, 0)
  const marks = lines.map((line, i) => {
    const place = { ...inkOver(line), ...penOf(topic) }
    if (!stroke) return <i key={i} className={INK} style={place} />
    // one line after the other, each for as long as it is wide
    const before = lines.slice(0, i).reduce((sum, l) => sum + l.w, 0) / total
    const drawing = { ease: "linear" as const, delay: stroke.delay + before * stroke.duration, duration: Math.max(SHORTEST_LINE, (line.w / total) * stroke.duration) }
    return (
      <motion.i
        key={i}
        data-slot="highlight"
        className={INK}
        style={place}
        initial={stroke.fresh ? { scaleX: 0 } : false}
        animate={{ scaleX: stroke.drawn ? 1 : 0 }}
        transition={stroke.drawn ? drawing : { duration: 0 }}
      />
    )
  })
  return <span className="pointer-events-none absolute inset-0 mix-blend-multiply">{marks}</span>
}
