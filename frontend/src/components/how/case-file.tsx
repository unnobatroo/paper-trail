import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react"
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotionConfig, useTransform, type MotionValue } from "motion/react"
import { ArrowRightIcon } from "lucide-react"

import { ContractNote } from "@/components/evidence-bits"
import { Paper } from "@/components/paper/paper"
import { Mascot } from "@/components/site/mascot"
import { Pin } from "@/components/site/pin"
import { SectionHeading } from "@/components/site/section-heading"
import { SiteLink } from "@/components/site/site-link"
import { buttonVariants } from "@/components/ui/button"
import { useScrolled } from "@/hooks/use-scrolled"
import { promisePath } from "@/lib/address"
import { longDay } from "@/lib/labels"
import { FADE, LAND } from "@/lib/motion"
import { PLACES, STOPS, pull } from "@/lib/pinboard"
import { sentenceBox, type CityPromise } from "@/lib/promises"
import { resultWording } from "@/lib/results"
import { StrategyMapContext } from "@/lib/strategy-map"
import { cn } from "@/lib/utils"

const BUILDINGS = ["Teleki tér market", "The Mayor’s Office", "Tücsöklak nursery", "Families’ temporary home", "Székhely kindergarten", "Pitypang kindergarten"]

/** One promise from the record, followed from the page it stands on to the last thing known about it. Scrolling brings up paper after paper. */
export function CaseFile({ promise }: { promise: CityPromise }) {
  const board = useRef<HTMLDivElement>(null)
  const still = !!useReducedMotionConfig()
  const followed = useScrolled(board, "0 0.7", "1 1")
  const [scrolled, setScrolled] = useState(-1)
  const reached = still ? STOPS.length - 1 : scrolled
  // the string always goes on to the pin of the last paper, however the page is scrolled: it never stops on the way
  const pulled = useMotionValue(still ? 1 : 0)
  useEffect(() => {
    if (still) return pulled.set(1)
    const going = animate(pulled, Math.max(reached, 0) / (STOPS.length - 1), LAND)
    return () => going.stop()
  }, [pulled, reached, still])
  // a paper is pinned up just before the string gets there, and taken down again on the way back
  useMotionValueEvent(followed, "change", (share) => setScrolled(share <= 0.001 ? -1 : Math.floor(share * (STOPS.length - 1) + 0.35)))
  const at = (place: keyof typeof PLACES) => ({ on: Object.keys(PLACES).indexOf(place) <= reached, still, place: PLACES[place] })

  return (
    <section aria-labelledby="case" className="mb-27.5 narrow:mb-16">
      <SectionHeading id="case" title="One promise, start to finish">This one is about solar panels on council buildings. We followed it from the plan to the last document we could find.</SectionHeading>
      <div ref={board} className="light pinboard relative h-215 rounded-lg narrow:h-auto narrow:px-3.5 narrow:pt-8 narrow:pb-6">
        <Follower pulled={pulled} />
        <ol className="[--paper-light:1] narrow:relative narrow:grid narrow:gap-7">
          <Pinned {...at("page")}>
            <Clipping promise={promise} drawn={reached >= 0} still={still} />
            <Caption when="2022" what="The promise">The plan recommends solar on every building the council runs.</Caption>
          </Pinned>
          <Pinned {...at("audits")}>
            <Caption when="2023" what="22 buildings checked" />
            <div aria-label="22 of 22" role="img" className="grid grid-cols-11 gap-1 px-4.5 pb-4.5">
              {Array.from({ length: 22 }, (_, i) => <i key={i} className="aspect-[3/4] rounded-t-[2px] bg-(--sand-9)" />)}
            </div>
          </Pinned>
          <Pinned {...at("six")}>
            <Caption when="22 April 2024" what="Six of them picked" />
            <ul className="grid gap-1.5 px-4.5 pb-4.5 font-hand text-[1.0625rem] leading-tight">
              {BUILDINGS.map((name) => <li key={name} className="flex gap-2 before:text-(--jade-11) before:content-['✓']">{name}</li>)}
            </ul>
          </Pinned>
          <Pinned {...at("tender")}>
            <Caption when="17 July 2025" what="Builders wanted">The council asks companies for offers on solar panels and a roof repair at the Mayor’s Office.</Caption>
          </Pinned>
          {promise.result === "done" ? (
            <Pinned {...at("roof")}>
              <Caption when={longDay(promise.row.done_at!)} what={resultWording("done").label}>{resultWording("done").sentence}</Caption>
              {promise.row.contract_changed && <ContractNote className="mx-4.5 mb-4.5" />}
            </Pinned>
          ) : (
            <Pinned {...at("roof")} open>
              <Caption when="Today" what="Panels on the roof?">We haven’t found anything that says the panels are up, so this promise stays open.</Caption>
            </Pinned>
          )}
        </ol>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" aria-hidden="true" className="pointer-events-none absolute inset-0 z-2 size-full drop-shadow-near narrow:hidden">
          <String pulled={pulled} />
        </svg>
        {STOPS.map(([x, y], i) => (
          <motion.i key={x + y} style={{ left: `${x}%`, top: `${y}%` }} className="absolute z-3 narrow:hidden" initial={false} animate={i <= reached ? { opacity: 1, x: 0, y: 0 } : { opacity: 0, x: -6, y: -12 }} transition={still ? { duration: 0 } : { ...LAND, opacity: FADE }}><Pin /></motion.i>
        ))}
        {/* pins nobody has needed yet */}
        {["right-[12%] top-[9%]", "right-[7%] top-[12%]", "right-[10%] top-[17%]"].map((spot) => <Pin key={spot} className={cn(spot, "narrow:hidden")} />)}
        <SiteLink to={promisePath(promise.id)} className={cn(buttonVariants({ variant: "secondary", size: "pill" }), "absolute right-[4%] bottom-[5%] shadow-paper narrow:static narrow:mx-auto narrow:mt-7 narrow:flex narrow:w-fit max-[23.4rem]:px-3 max-[23.4rem]:text-sm")}>See its page and sources<ArrowRightIcon aria-hidden="true" /></SiteLink>
      </div>
    </section>
  )
}

function String({ pulled }: { pulled: MotionValue<number> }) {
  const d = useTransform(pulled, (share) => pull(share).path)
  return (
    <g strokeLinejoin="round">
      <motion.path d={d} stroke="var(--ruby-11)" strokeWidth={2.8} vectorEffect="non-scaling-stroke" />
      {/* the twist of the thread */}
      <motion.path d={d} stroke="var(--ruby-9)" strokeWidth={1.2} strokeDasharray="4 2" vectorEffect="non-scaling-stroke" />
    </g>
  )
}

/** The character has the end of the string and walks along with it, from paper to paper, and behind them. */
function Follower({ pulled }: { pulled: MotionValue<number> }) {
  const x = useTransform(pulled, (share) => `${pull(share).end.x}%`)
  const y = useTransform(pulled, (share) => `${pull(share).end.y}%`)
  return (
    <motion.div aria-hidden="true" style={{ x, y }} className="pointer-events-none absolute inset-0 narrow:hidden">
      <Mascot size={73} mood="search" className="absolute! top-0 left-0 -translate-x-[95%] -translate-y-[92%]" />
    </motion.div>
  )
}

type PinnedProps = { on: boolean; still: boolean; place: { left: number; top: number; width: number }; open?: boolean; children: ReactNode }

/** A pinned paper. An open one is still an empty place. */
function Pinned({ on, still, place: { left, top, width }, open, children }: PinnedProps) {
  return (
    <motion.li
      style={{ "--x": `${left}%`, "--y": `${top}%`, "--w": `${width}%` } as CSSProperties}
      className="group/pinned absolute top-(--y) left-(--x) z-1 w-(--w) narrow:static narrow:mx-auto narrow:w-full narrow:max-w-84"
      initial={false}
      animate={on ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: -18, scale: 1.03 }}
      transition={still ? { duration: 0 } : { ...LAND, opacity: FADE }}
    >
      <div className={cn("relative rounded-[3px]", open ? "border-2 border-dashed border-(--sand-11) bg-(--sand-2) text-foreground" : "light paper")}>
        {/* on a phone the papers hang below each other, each on a string from the one before */}
        <i aria-hidden="true" className="absolute -top-8 left-1/2 z-2 hidden h-11 w-0.75 -translate-x-1/2 bg-(--ruby-9) drop-shadow-near narrow:group-not-first/pinned:block" />
        <Pin className="top-3 left-1/2 z-3 hidden narrow:block" />
        {children}
      </div>
    </motion.li>
  )
}

function Caption({ when, what, children }: { when: string; what: string; children?: ReactNode }) {
  return (
    <div className="px-4.5 pt-4.5 pb-4">
      <p className="font-hand text-[1.0625rem] text-muted-foreground">{when}</p>
      <h3 className="text-[1.3125rem] leading-tight font-[670] tracking-[-0.035em]">{what}</h3>
      {children && <p className="mt-1.5 text-[1.0625rem] leading-[1.4] text-foreground/80">{children}</p>}
    </div>
  )
}

/** The sentence as it stands on the page, with a few lines around it. */
function Clipping({ promise, drawn, still }: { promise: CityPromise; drawn: boolean; still: boolean }) {
  const map = useContext(StrategyMapContext)
  const box = useMemo(() => sentenceBox(promise.lines), [promise])
  const tall = map ? map.page_height / map.page_width : 1.4167
  return (
    <div className="relative aspect-[1.9] overflow-clip rounded-t-[3px] bg-white">
      <div className="absolute left-[-12%] w-[124%] page-shape" style={{ top: `${(0.22 - box.y * 1.24 * tall) * 190}%` }}>
        <Paper promise={promise} large stroke={{ drawn, fresh: !still, delay: 0.3, duration: 0.9 }} />
      </div>
    </div>
  )
}
