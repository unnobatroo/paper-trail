import { useLayoutEffect, useState, type CSSProperties, type RefObject } from "react"
import { animate, motion, useMotionValue, useReducedMotionConfig } from "motion/react"

import { Paper } from "@/components/paper/paper"
import { Clip } from "@/components/site/clip"
import { Skeleton } from "@/components/ui/skeleton"
import { clipPlace } from "@/lib/clip-place"
import { LAY, SLIDE } from "@/lib/motion"
import { sentenceBox, type CityPromise } from "@/lib/promises"
import type { Lifted } from "@/lib/site-navigation"
import { READING } from "@/lib/reading"

/** The marker once more, for a visitor who points at the words it marks. */
const AGAIN = { delay: 0, duration: 0.8 }

type Props = {
  promise: CityPromise
  /** Where the page was picked up, when it was. */
  lifted?: Lifted
  /** The page can't be laid with its sentence in sight yet: it comes when it can. */
  coming: boolean
  /** The visitor goes back in the list. */
  back: boolean
  /** How often the visitor asked to see the sentence again. */
  asked: number
  /** How many pages the strategy has, when that is known. */
  pages: number | undefined
  sheetRef: RefObject<HTMLDivElement | null>
}

/** The page the promise stands on, as wide as its card, with a marker running along the sentence. */
export function PromiseSheet({ promise, lifted, coming, back, asked, pages, sheetRef }: Props) {
  const still = useReducedMotionConfig()
  const [start] = useState({ id: promise.id, coming, lifted: coming ? undefined : lifted })
  // the first one is brought here or simply lies here; from then on they slide
  const [moved, setMoved] = useState(false)
  if (!moved && promise.id !== start.id) setMoved(true)
  const flight = useFlight(start.lifted, sheetRef)
  // a landscape page among upright ones: its own picture says so
  const [shape, setShape] = useState<{ page: number; tall: number }>()
  const sentence = sentenceBox(promise.lines)

  return (
    <motion.div
      style={flight}
      className="sticky top-24 z-2 h-[calc(100dvh-7rem)] narrow:relative narrow:top-0 narrow:h-[46dvh] print:hidden"
    >
      <Clip key={promise.id} small at={clipPlace(promise.id)} className="narrow:hidden" />
      <div className="absolute inset-0 overflow-clip rounded-2xl shadow-card [--eye:46cqh] [--w:100cqw] [container-type:size] narrow:rounded-none narrow:[--eye:58cqh] narrow:[--w:118cqw]">
        {/* the paper goes on under a page that is shorter than its card */}
        <span aria-hidden="true" className="absolute inset-0 bg-white brightness-(--paper-light)" />
        {coming ? <Skeleton role="status" aria-label="Loading the page" className="light absolute inset-0 rounded-none" /> : (
          <motion.div
            key={promise.id}
            ref={sheetRef}
            data-sheet
            // the sentence at the height of the eye, but no gap over the page, nor under one that is long enough
            className="light absolute top-[min(0px,max(100cqh-var(--w)*var(--page-tall),var(--eye)-var(--middle)*var(--w)*var(--page-tall)))] left-[calc(50cqw-var(--w)/2)] page-shape w-(--w)"
            style={{ "--middle": sentence.y + sentence.h / 2, ...(shape?.page === promise.page && { "--page-tall": shape.tall }) } as CSSProperties}
            initial={!moved && !start.coming ? false : { opacity: 0, x: !moved ? 0 : back ? -28 : 28 }}
            animate={{ opacity: 1, x: 0 }}
            transition={SLIDE}
          >
            <Paper promise={promise} large onShape={(tall) => setShape({ page: promise.page, tall })} stroke={{ drawn: true, fresh: !still, again: asked, ...(asked ? AGAIN : READING) }} />
          </motion.div>
        )}
        <span className="absolute bottom-3.5 left-3.5 z-2 rounded-xl bg-ink px-3 py-0.75 text-[0.8438rem] text-white">
          Page {promise.page}{pages && ` of ${pages}`}
        </span>
      </div>
    </motion.div>
  )
}

/** Brings the card from where its page was picked up to its place, so that the page in it covers the one picked up. */
function useFlight(from: Lifted | undefined, page: RefObject<HTMLDivElement | null>) {
  const still = useReducedMotionConfig()
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const scale = useMotionValue(1)

  // before the first paint, so it is never seen in its place too early
  useLayoutEffect(() => {
    const sheet = page.current?.getBoundingClientRect()
    const card = page.current?.parentElement?.getBoundingClientRect()
    if (!from || !sheet || !card || still) return
    const small = from.width / sheet.width
    // the page's top left corner over the one picked up; the card shrinks around its own middle
    const shift = (to: number, corner: number, middle: number) => to - middle - small * (corner - middle)
    x.jump(shift(from.x, sheet.x, card.x + card.width / 2))
    y.jump(shift(from.y, sheet.y, card.y + card.height / 2))
    scale.jump(small)
    const flight = [animate(x, 0, LAY), animate(y, 0, LAY), animate(scale, 1, LAY)]
    return () => flight.forEach((f) => f.stop())
  }, [from, still, page, x, y, scale])

  return { x, y, scale }
}
