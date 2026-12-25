import { useEffect, useRef } from "react"
import { animate, useInView, useReducedMotionConfig } from "motion/react"

import { Arrive } from "@/components/site/arrive"
import { SectionHeading } from "@/components/site/section-heading"
import { SiteLink } from "@/components/site/site-link"
import { promisePath } from "@/lib/address"
import { DRAW } from "@/lib/motion"
import { promiseOf, type CityPromise } from "@/lib/promises"

const DUE = new Date(2031, 0, 1)
const daysLeft = () => Math.max(0, Math.ceil((DUE.getTime() - Date.now()) / 86_400_000))

/** By the id of a mention. */
const GOALS = [
  { id: 43, big: "40%", rest: "less CO₂ than in 2010" },
  { id: 2, big: "500 m", rest: "at most to a public green space" },
  { id: 192, big: "Every", rest: "street gets some greenery" },
]

/** The goals the council set itself for 2030, and how long that still is. */
export function Countdown({ promises }: { promises: CityPromise[] }) {
  // one that is no longer in the data is left out
  const goals = GOALS.flatMap(({ id, ...goal }) => {
    const promise = promiseOf(promises, id)
    return promise ? [{ ...goal, id: promise.id }] : []
  })
  if (!goals.length) return null
  return (
    <section aria-labelledby="due" className="mx-auto mb-27.5 max-w-[75rem] px-6 narrow:mb-16 narrow:px-4.5">
      <SectionHeading id="due" title="Due by 2030">The council gave itself until 2030 for {["this", "these two", "these three"][goals.length - 1]}.</SectionHeading>
      <div className="grid grid-cols-[19rem_1fr] items-stretch gap-10 narrow:grid-cols-1 narrow:gap-7">
        <Arrive tilt={-2} className="narrow:mx-auto narrow:w-66">
          <div className="light relative h-full rounded-[3px] bg-white text-center text-foreground shadow-paper brightness-(--paper-light)">
            <p className="flex justify-between bg-(--ruby-11) px-7 pt-4 pb-3 text-[1.1875rem] font-[680] text-white before:size-3.5 before:rounded-full before:bg-white/90 after:size-3.5 after:rounded-full after:bg-white/90">2030</p>
            <div className="px-6 pt-9 pb-7">
              <Days />
              <p className="mt-2.5 font-hand text-[1.3125rem] text-balance">days left until the end of 2030</p>
            </div>
          </div>
        </Arrive>
        <ol className="grid grid-cols-3 gap-5 narrow:grid-cols-1 narrow:gap-3.5">
          {goals.map(({ id, big, rest }, i) => (
            <li key={id}>
              <Arrive order={i + 1} className="h-full">
                <SiteLink to={promisePath(id)} className="panel group flex h-full min-h-56 flex-col justify-between p-6 narrow:min-h-0 narrow:gap-2">
                  <b className="text-[clamp(2.75rem,4.4vw,4rem)] leading-none font-[690] tracking-[-0.07em]"><span className="marked bg-[linear-gradient(var(--mark),var(--mark))] bg-size-[0%_100%] bg-no-repeat transition-[background-size] duration-350 ease-settle [background-color:transparent] text-foreground group-hover:bg-size-[100%_100%] group-hover:text-ink">{big}</span></b>
                  <span className="text-[1.3125rem] leading-[1.25] font-[560] tracking-[-0.03em]">{rest}</span>
                </SiteLink>
              </Arrive>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/** The days run down to what is left of them. */
function Days() {
  const text = useRef<HTMLParagraphElement>(null)
  const still = useReducedMotionConfig()
  const seen = useInView(text, { once: true, amount: 0.6 })
  useEffect(() => {
    if (!seen || still) return
    const left = daysLeft()
    const run = animate(left + 90, left, { ...DRAW, onUpdate: (n) => text.current && (text.current.textContent = Math.round(n).toLocaleString("en")) })
    return () => {
      run.stop()
      if (text.current) text.current.textContent = left.toLocaleString("en")
    }
  }, [seen, still])
  return <p ref={text} className="text-[4.5rem] leading-none font-[720] tracking-[-0.045em] tabular-nums">{daysLeft().toLocaleString("en")}</p>
}
