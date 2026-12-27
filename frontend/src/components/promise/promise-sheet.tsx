import { useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react"
import { animate, motion, useMotionValue, useReducedMotionConfig } from "motion/react"

import { Glass } from "@/components/glass"
import { Paper } from "@/components/paper/paper"
import { Clip } from "@/components/site/clip"
import { Skeleton } from "@/components/ui/skeleton"
import { LAY, SLIDE } from "@/lib/motion"
import { sentenceBox, type CityPromise } from "@/lib/promises"
import type { Lifted } from "@/lib/site-navigation"
import { READING } from "@/lib/reading"

type Props = {
  promise: CityPromise
  /** Where the page was picked up, when it was. */
  lifted?: Lifted
  /** The page can't be laid with its sentence in sight yet: it comes when it can. */
  coming: boolean
  /** The visitor goes back in the list. */
  back: boolean
  /** How many pages the strategy has, when that is known. */
  pages: number | undefined
  sheetRef: RefObject<HTMLDivElement | null>
}

/** The page the promise stands on, as wide as its card, with a marker running along the sentence. */
export function PromiseSheet({ promise, lifted, coming, back, pages, sheetRef }: Props) {
  const still = useReducedMotionConfig()
  const [start] = useState({ id: promise.id, coming, lifted: coming ? undefined : lifted })
  // the first one is brought here or simply lies here; from then on they slide
  const [moved, setMoved] = useState(false)
  if (!moved && promise.id !== start.id) setMoved(true)
  // a landscape page among upright ones: its own picture says so
  const [shape, setShape] = useState<{ page: number; tall: number }>()
  const scroller = useRef<HTMLDivElement>(null)
  const { y, h } = sentenceBox(promise.lines)
  const middle = y + h / 2
  // the sentence at the height of the eye, in whatever room there is. before the flight, which looks where the page lies
  useLayoutEffect(() => {
    const [pane, page] = [scroller.current!, sheetRef.current]
    if (!page) return
    const look = () => { pane.scrollTop = middle * page.offsetHeight - pane.clientHeight * 0.46 }
    look()
    const resized = new ResizeObserver(look)
    resized.observe(pane)
    resized.observe(page)
    return () => resized.disconnect()
  }, [middle, promise.id, coming, sheetRef])
  const flight = useFlight(start.lifted, sheetRef)

  return (
    <motion.div
      style={flight}
      className="sticky top-24 z-2 h-[calc(100dvh-7rem)] roomy:relative roomy:top-0 roomy:h-auto narrow:relative narrow:top-0 narrow:h-[46dvh] print:hidden"
    >
      <Clip small at={72} className="narrow:hidden" />
      <div className="absolute inset-0 overflow-clip rounded-2xl shadow-card narrow:rounded-none">
        {/* the paper goes on under a page that is shorter than its card */}
        <span aria-hidden="true" className="absolute inset-0 bg-white brightness-(--paper-light)" />
        {/* on a phone only the page itself scrolls */}
        <div ref={scroller} role="group" aria-label={`Page ${promise.page}`} tabIndex={0} className="absolute inset-0 overflow-x-hidden overflow-y-auto scroll-fade scrollbar-none focus-visible:-outline-offset-3 [--w:100cqw] [container-type:size] narrow:overflow-hidden narrow:mask-none narrow:[--w:118cqw]">
        {coming ? <Skeleton role="status" aria-label="Loading the page" className="light absolute inset-0 rounded-none" /> : (
          <motion.div
            key={promise.id}
            ref={sheetRef}
            data-sheet
            className="light relative left-[calc(50cqw-var(--w)/2)] page-shape w-(--w)"
            style={(shape?.page === promise.page ? { "--page-tall": shape.tall } : {}) as CSSProperties}
            initial={!moved && !start.coming ? false : { opacity: 0, x: !moved ? 0 : back ? -28 : 28 }}
            animate={{ opacity: 1, x: 0 }}
            transition={SLIDE}
          >
            <Paper promise={promise} large onShape={(tall) => setShape({ page: promise.page, tall })} stroke={{ drawn: true, fresh: !still, ...READING }} />
          </motion.div>
        )}
        </div>
        <span className="absolute bottom-3.5 left-3.5 isolate z-2 rounded-full px-3.5 py-1.5 text-xs font-semibold">
          <Glass radius={16} />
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
