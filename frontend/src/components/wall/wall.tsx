import { memo, useCallback, useContext, useMemo, useRef, useState, type ReactNode, type Ref } from "react"
import { useMeasure } from "@uidotdev/usehooks"
import { AnimatePresence, motion } from "motion/react"

import { useMeta } from "@/api/hooks"
import { ArrangeSwitch } from "@/components/wall/arrange-switch"
import { LiftedPage } from "@/components/wall/lifted-page"
import { WallLinks } from "@/components/wall/wall-links"
import { useWallMotion } from "@/hooks/use-wall-motion"
import { promisePath } from "@/lib/address"
import { smallPage } from "@/lib/pages"
import type { CityPromise, StrategyMap } from "@/lib/promises"
import type { Result } from "@/lib/results"
import { useGo } from "@/lib/site-navigation"
import { StrategyMapContext } from "@/lib/strategy-map"
import { topicLook } from "@/lib/topics"
import { cn } from "@/lib/utils"
import { arrange, type Arrangement, type Plan } from "@/lib/wall/arrange"

/** What stands above and below the pages when they are fitted to the window. In pixels. */
const AROUND_PAGES = 270

/** The whole plan at once: every page with its promises marked, or the promises by topic or by result. */
export function Wall({ promises }: { promises: CityPromise[] }) {
  const go = useGo()
  const map = useContext(StrategyMapContext)
  const topics = useMeta().data?.topics
  const field = useRef<HTMLDivElement>(null)
  const pages = useRef<HTMLDivElement>(null)
  const marks = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)

  const [wanted, setWanted] = useState<Arrangement>("pages")
  const arrangement = !map && wanted === "pages" ? "topics" : wanted
  const [picked, setPicked] = useState<number | null>(null)

  const [measure, { width }] = useMeasure<HTMLDivElement>()
  const fieldRef = useCallback(
    (element: HTMLDivElement | null) => {
      field.current = element
      measure(element)
    },
    [measure],
  )
  const plan = useMemo(
    // the window's height counts when the width changes, not when a phone's address bar slides away
    () => (width ? arrange(arrangement, { promises, topics: topics ?? [], map, room: { width, height: window.innerHeight - AROUND_PAGES } }) : undefined),
    [arrangement, promises, topics, map, width],
  )
  const waiting = useWallMotion(plan, { field, pages, marks })
  const open = useCallback((id: number) => go(promisePath(id), { lifted: sheet.current?.getBoundingClientRect() }), [go])
  const promise = plan?.places.has(picked ?? -1) ? promises.find((p) => p.id === picked) : undefined

  return (
    <section aria-labelledby="wall-title" className="dark relative z-6 min-h-dvh rounded-t-[2.125rem] bg-(--jade-3) px-10 pt-14 pb-16 text-foreground narrow:rounded-t-[1.625rem] narrow:px-3.5 narrow:pt-10 narrow:pb-12.5">
      <div className="mb-7.5 flex items-end justify-between gap-6 narrow:grid narrow:justify-items-start narrow:gap-4.5">
        <div>
          <h2 id="wall-title" className="text-[clamp(2.125rem,4vw,3.625rem)] leading-none font-[660] tracking-[-0.055em] narrow:text-[2.375rem]">Here’s the whole plan.</h2>
          <p className="mt-3 text-muted-foreground">
            {map && `${map.pages} pages, `}
            {promises.length} {promises.length === 1 ? "promise" : "promises"}.{" "}
            <span className="[@media(hover:none)]:hidden">Point at {map ? "a page" : "one"} to pick it up.</span>
            <span className="[@media(hover:hover)]:hidden">Tap one to read it.</span>
          </p>
        </div>
        <ArrangeSwitch
          value={arrangement}
          withPages={!!map}
          onChange={(to) => {
            setPicked(null)
            setWanted(to)
          }}
        />
      </div>
      <div
        ref={fieldRef}
        role="group"
        aria-label="Every promise. The arrow keys go from one to the next."
        style={{ height: plan?.height }}
        className={cn("relative", waiting && "*:opacity-0")}
        onPointerLeave={() => setPicked(null)}
      >
        {plan && (
          <>
            {map && plan.page && <Pages ref={pages} map={map} page={plan.page} promises={promises} faded={arrangement !== "pages"} />}
            <Marks ref={marks} promises={promises} plan={plan} picked={picked} />
            <GroupNames plan={plan} />
            <WallLinks promises={promises} plan={plan} onPick={setPicked} onOpen={open} />
            <AnimatePresence>
              {promise && <LiftedPage key="lifted" promise={promise} plan={plan} wallWidth={width!} sheetRef={sheet} />}
            </AnimatePresence>
          </>
        )}
      </div>
    </section>
  )
}

type PagesProps = { ref: Ref<HTMLDivElement>; map: StrategyMap; page: NonNullable<Plan["page"]>; promises: CityPromise[]; faded: boolean }

/** Every page of the strategy, the ones without a promise standing back. */
const Pages = memo(function Pages({ ref, map, page, promises, faded }: PagesProps) {
  const holding = new Set(promises.map((p) => p.page))
  return (
    <div ref={ref} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 transition-opacity duration-280", faded && "opacity-0")}>
      {Array.from({ length: map.pages }, (_, i) => {
        const { x, y, width, height } = page(i + 1)
        return <i key={i} className={cn("absolute rounded-xs", !holding.has(i + 1) && "opacity-30")} style={{ left: x, top: y, width, height, ...smallPage(map, i + 1) }} />
      })}
    </div>
  )
})

const TILE: Record<Result, string> = {
  done: "bg-success",
  progress: "bg-success",
  review: "bg-mark",
  gap: "bg-(--jade-5) inset-ring-[1.5px] inset-ring-(--jade-8)",
  unsearched: "border-[1.5px] border-dashed border-(--jade-9)",
}

type MarksProps = { ref: Ref<HTMLDivElement>; promises: CityPromise[]; plan: Plan; picked: number | null }

/** What is drawn for each promise: its sentence on the page, or a tile in the colour of its result. */
function Marks({ ref, promises, plan, picked }: MarksProps) {
  const results = useMemo(() => new Map(promises.map((p) => [p.id, p.result])), [promises])
  const onPages = plan.arrangement === "pages"
  return (
    <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0">
      {[...plan.places].map(([id, { mark }]) => (
        <i
          key={id}
          className={cn(
            "absolute top-0 left-0 origin-top-left keep-color",
            onPages ? "rounded-[1px] bg-mark mix-blend-multiply" : ["rounded-[5px]", TILE[results.get(id)!]],
            !onPages && id === picked && "outline-3 outline-offset-1 outline-white",
          )}
          style={{ width: mark.width, height: mark.height, transform: `translate(${mark.x}px,${mark.y}px)` }}
        />
      ))}
    </div>
  )
}

function GroupNames({ plan }: { plan: Plan }): ReactNode {
  return (
    <AnimatePresence>
      {plan.groups.map((g) => {
        const Icon = plan.arrangement === "topics" ? topicLook(g.key).icon : null
        return (
          <motion.p
            key={`${plan.arrangement} ${g.key}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 0.25 } }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            className="absolute flex h-7 items-center gap-1.75 text-base whitespace-nowrap narrow:text-sm"
            style={{ left: g.x, top: g.y, maxWidth: g.width }}
          >
            {Icon && <Icon className="size-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />}
            <b title={g.label} className="truncate font-[650] tracking-[-0.025em]">{g.label}</b>
            <span className="text-muted-foreground">{g.ids.length}</span>
          </motion.p>
        )
      })}
    </AnimatePresence>
  )
}
