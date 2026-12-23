import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from "react"
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, type Variants } from "motion/react"
import { CheckIcon } from "lucide-react"

import { Paper } from "@/components/paper/paper"
import { Stamp } from "@/components/site/stamp"
import { BRING, LAY, TOSS } from "@/lib/motion"
import { sentenceBox, type CityPromise } from "@/lib/promises"
import { isProven, resultWording } from "@/lib/results"
import type { Lifted } from "@/lib/site-navigation"
import { READING } from "@/lib/reading"

/** The pages under the top one, waiting for their turn. */
const UNDERNEATH = { x: 14, y: 10, rotate: 1.4, scale: 0.985 }
const OFF = { x: "-115%", y: -40, rotate: -13, zIndex: 2 }
const LYING = { x: 0, y: 0, rotate: -0.6, scale: 1, opacity: 1, zIndex: 1 }
/** The marker once more, for a visitor who points at the words it marks. */
const AGAIN = { delay: 0, duration: 0.4 }

/** Onto the pile and off it: the next page lies under this one, the one before is brought back over it. */
const PILE: Variants = {
  // over the desk alone, when it had to be waited for
  first: { ...UNDERNEATH, opacity: 0 },
  enter: (back: boolean) => (back ? OFF : UNDERNEATH),
  lie: (back: boolean) => ({ ...LYING, transition: back ? { ...BRING, zIndex: { delay: BRING.duration } } : LAY }),
  // covered by the one brought back, it goes once nobody can see it
  leave: (back: boolean) => (back ? { opacity: 0, transition: { delay: BRING.duration, duration: 0 } } : { ...OFF, transition: TOSS }),
}

type Props = {
  promise: CityPromise
  /** How many sources a person confirmed that show it. */
  proof: number
  /** Where the page was picked up, when it was. */
  lifted?: Lifted
  /** The page can't be laid with its sentence in the middle yet: it comes when it can. */
  coming: boolean
  /** The visitor goes back in the list. */
  back: boolean
  /** How often the visitor asked to see the sentence again. */
  asked: number
  /** How many pages the strategy has, when that is known. */
  pages: number | undefined
  sheetRef: Ref<HTMLDivElement>
}

/** The page the promise stands on, large, with a marker running along the sentence. The page before it slides off the pile. */
export function PromiseSheet({ promise, proof, lifted, coming, back, asked, pages, sheetRef }: Props) {
  const still = useReducedMotion()
  const first = useRef(true)
  const [late, setLate] = useState(coming)
  useEffect(() => {
    first.current = false
  }, [])
  const sentence = promise.lines.length ? sentenceBox(promise.lines) : { y: 0.3, h: 0 }

  return (
    <div className="sticky top-0 h-dvh [--w:clamp(35rem,56vw,56.25rem)] narrow:relative narrow:h-[46dvh] narrow:overflow-clip narrow:[--w:132vw] print:hidden">
      <AnimatePresence custom={back}>
        {!coming && <motion.div
          key={promise.id}
          ref={sheetRef}
          className="absolute top-[calc(44dvh-var(--middle)*var(--w)*var(--page-tall))] right-0 z-1 w-(--w) narrow:top-[calc(27dvh-var(--middle)*var(--w)*var(--page-tall))] narrow:right-auto narrow:left-[calc(50%-var(--w)*0.55)]"
          style={{ "--middle": sentence.y + sentence.h / 2 } as CSSProperties}
          custom={back}
          variants={PILE}
          initial={first.current ? false : late ? "first" : "enter"}
          animate="lie"
          onAnimationComplete={() => setLate(false)}
          exit={still ? { opacity: 0 } : "leave"}
        >
          <FlyIn from={first.current ? lifted : undefined}>
            <div data-sheet className="relative light paper page-shape shadow-[0_0_0_1px_#0000000f,0_2px_3px_#00000012,0_30px_60px_-18px_#00000042]">
              <Paper promise={promise} large stroke={{ drawn: true, fresh: !still, again: asked, ...(asked ? AGAIN : READING) }}>
                {isProven(promise.result) && proof > 0 && (
                  // in the margin, half off the paper, so it covers none of the words
                  <motion.div
                    className="absolute -right-[6.5%] -translate-y-1/2 narrow:hidden"
                    style={{ top: `${(sentence.y + sentence.h / 2) * 100}%` }}
                    initial={still ? false : { opacity: 0, scale: 1.9, rotate: -20 }}
                    animate={{ opacity: 1, scale: 1, rotate: 7 }}
                    transition={{ delay: READING.delay + READING.duration + 0.27, type: "spring", stiffness: 700, damping: 30 }}
                  >
                    <Stamp className="grid justify-items-center gap-0.75 px-4 pt-3 pb-2.75 text-center text-[1.375rem]">
                      <CheckIcon className="size-6" strokeWidth={3} aria-hidden="true" />
                      <span className="w-min min-w-[5em]">{resultWording(promise.result).label}</span>
                    </Stamp>
                  </motion.div>
                )}
              </Paper>
            </div>
          </FlyIn>
        </motion.div>}
      </AnimatePresence>
      <span className="absolute right-4 bottom-4.5 z-2 rounded-[0.875rem] bg-ink px-3 py-0.75 text-[0.8438rem] text-white narrow:bottom-3.5">
        Page {promise.page}{pages && ` of ${pages}`}
      </span>
    </div>
  )
}

/** Brings what is inside from where it was picked up to where it now lies. */
function FlyIn({ from, children }: { from: Lifted | undefined; children: React.ReactNode }) {
  const still = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const scale = useMotionValue(1)

  // once, when it appears: before the first paint, so it is never seen in its place too early
  const start = useRef(from)
  useLayoutEffect(() => {
    const place = ref.current?.getBoundingClientRect()
    if (!start.current || !place || still) return
    const { x: left, y: top, width, height } = start.current
    x.jump(left + width / 2 - (place.x + place.width / 2))
    y.jump(top + height / 2 - (place.y + place.height / 2))
    scale.jump(width / place.width)
    const flight = [animate(x, 0, LAY), animate(y, 0, LAY), animate(scale, 1, LAY)]
    return () => flight.forEach((f) => f.stop())
  }, [still, x, y, scale])

  return <motion.div ref={ref} style={{ x, y, scale }}>{children}</motion.div>
}
