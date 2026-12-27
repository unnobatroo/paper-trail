import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react"
import { useMeasure, useMediaQuery } from "@uidotdev/usehooks"
import { AnimatePresence, motion } from "motion/react"
import { ArrowRightIcon, FilesIcon, ScaleIcon, ShapesIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { Highlight } from "@/components/site/highlight"
import { Switch } from "@/components/site/switch"
import { GroupLinks } from "@/components/wall/group-links"
import { LiftedPage } from "@/components/wall/lifted-page"
import { WallLinks } from "@/components/wall/wall-links"
import { useWallMotion } from "@/hooks/use-wall-motion"
import { promisePath } from "@/lib/address"
import { counted } from "@/lib/labels"
import { smallPage } from "@/lib/pages"
import { sentenceBox, type CityPromise, type StrategyMap } from "@/lib/promises"
import type { Result } from "@/lib/results"
import { useGo } from "@/lib/site-navigation"
import { StrategyMapContext } from "@/lib/strategy-map"
import { OTHER, penOf, topicLook } from "@/lib/topics"
import { cn } from "@/lib/utils"
import { arrange, type Arrangement, type Plan } from "@/lib/wall/arrange"

const ARRANGEMENTS = [
  { key: "pages" as const, label: "Pages", icon: FilesIcon },
  { key: "topics" as const, label: "Topics", icon: ShapesIcon },
  { key: "results" as const, label: "Results", icon: ScaleIcon },
]

/** What stands above and below the pages when they are fitted to the window. In pixels. */
const AROUND_PAGES = 270

/** How many pages there seem to be, by the last one with a promise: for their room while the map is on its way. */
const likely = (promises: CityPromise[]) => ({ pages: Math.max(...promises.map((p) => p.page)), page_width: 1, page_height: 1.4167 })

/** How wide it was last. Coming back it has its height from the start, for the scroll to return to. */
let lastWidth: number | null = null

type Props = {
  promises: CityPromise[]
  mapComing: boolean
  /** How the visitor wants it hung. */
  wanted: Arrangement
  onArrange: (to: Arrangement) => void
}

/** The whole plan at once: every page with its promises marked, or the promises by topic or by result. */
export function Wall({ promises, mapComing, wanted, onArrange }: Props) {
  const go = useGo()
  const touch = useMediaQuery("(hover: none)")
  const map = useContext(StrategyMapContext)
  const topics = useMeta().data?.topics
  const field = useRef<HTMLDivElement>(null)
  const pages = useRef<HTMLDivElement>(null)
  const marks = useRef<HTMLDivElement>(null)
  const sheet = useRef<HTMLDivElement>(null)

  const arrangement = !map && !mapComing && wanted === "pages" ? "topics" : wanted
  const byGroup = touch && arrangement !== "pages"
  const [picked, setPicked] = useState<number | null>(null)

  const [measure, { width: measured }] = useMeasure<HTMLDivElement>()
  const width = measured ?? lastWidth
  useEffect(() => {
    lastWidth = width
  }, [width])
  const fieldRef = useCallback(
    (element: HTMLDivElement | null) => {
      field.current = element
      measure(element)
    },
    [measure],
  )
  const layout = useMemo(() => map ?? (mapComing ? likely(promises) : undefined), [map, mapComing, promises])
  const plan = useMemo(
    // the window's height counts when the width changes, not when a phone's address bar slides away
    () => (width ? arrange(arrangement, { promises, topics: topics ?? [], map: layout, room: { width, height: window.innerHeight - AROUND_PAGES } }) : undefined),
    [arrangement, promises, topics, layout, width],
  )
  // the pages' room stays free until they can all be hung in their place
  const free = mapComing && arrangement === "pages"
  const waiting = useWallMotion(free ? undefined : plan, { field, pages, marks })
  const open = useCallback((id: number) => go(promisePath(id), { lifted: sheet.current?.getBoundingClientRect() }), [go])
  const promise = plan?.places.has(picked ?? -1) ? promises.find((p) => p.id === picked) : undefined

  return (
    <section aria-labelledby="wall-title" className="relative z-6 px-10 pt-16 pb-24 narrow:px-3.5 narrow:pt-10 narrow:pb-15">
      <div className="mb-7.5 flex items-end justify-between gap-6 narrow:grid narrow:justify-center narrow:justify-items-center narrow:text-center narrow:gap-4.5">
        <div>
          <h2 id="wall-title" className="text-[clamp(2.125rem,4vw,3.625rem)] leading-none font-[660] tracking-[-0.055em] narrow:text-[2.375rem]">Here’s the <Highlight>whole plan</Highlight></h2>
          <p className="mt-3.5 text-muted-foreground">
            {map && `${map.pages} pages, `}
            {counted(promises.length, "promise")}.{" "}
            <span className="[@media(hover:none)]:hidden">Point at {arrangement === "pages" ? "a page" : "one"} to pick it up.</span>
            <span className="[@media(hover:hover)]:hidden">{byGroup ? "Tap a group to open it." : "Tap one to read it."}</span>
          </p>
        </div>
        <Switch
          label="Arrange by"
          choices={ARRANGEMENTS.filter((a) => layout || a.key !== "pages")}
          value={arrangement}
          onChange={(to) => {
            setPicked(null)
            onArrange(to)
          }}
        />
      </div>
      <div
        ref={fieldRef}
        role="group"
        aria-label={byGroup ? "Every promise, in groups" : "Every promise. The arrow keys go from one to the next."}
        style={{ height: plan?.height }}
        className={cn("relative", waiting && "*:opacity-0")}
        onPointerLeave={() => setPicked(null)}
      >
        {plan && !free && (
          <>
            {map && plan.page && <Pages ref={pages} promises={promises} map={map} page={plan.page} hidden={arrangement !== "pages"} />}
            <Marks ref={marks} promises={promises} plan={plan} picked={picked} />
            <GroupNames plan={plan} linked={byGroup} />
            {byGroup ? <GroupLinks plan={plan} /> : <WallLinks promises={promises} plan={plan} onPick={setPicked} onOpen={open} />}
            <AnimatePresence>
              {promise && <LiftedPage key="lifted" promise={promise} plan={plan} wallWidth={width!} sheetRef={sheet} />}
            </AnimatePresence>
          </>
        )}
      </div>
    </section>
  )
}

type PagesProps = { ref: Ref<HTMLDivElement>; promises: CityPromise[]; map: StrategyMap; page: NonNullable<Plan["page"]>; hidden: boolean }

/** Every page of the strategy, with its sentences marked on it: page and marks move as one. */
const Pages = memo(function Pages({ ref, promises, map, page, hidden }: PagesProps) {
  const marked = useMemo(() => {
    const byPage = new Map<number, CityPromise[]>()
    for (const p of promises) if (p.lines.length) byPage.set(p.page, [...(byPage.get(p.page) ?? []), p])
    return byPage
  }, [promises])
  return (
    <div ref={ref} aria-hidden="true" className={cn("pointer-events-none absolute inset-0 transition-opacity duration-500", hidden && "overflow-clip opacity-0")}>
      {Array.from({ length: map.pages }, (_, i) => {
        const { x, y, width, height } = page(i + 1)
        return <i key={i} data-home-page={hidden ? undefined : i + 1} className="absolute rounded-xs bg-white shadow-[0_0_0_1px_#0000000f,0_1px_2px_#0000001f,0_7px_10px_-6px_#00000040] dark:brightness-88" style={{ left: x, top: y, width, height, ...smallPage(map, i + 1) }}>
            {marked.get(i + 1)?.map((p) => {
              const { x, y, w, h } = sentenceBox(p.lines)
              return <i key={p.id} data-mark={p.id} className="absolute rounded-[1px] bg-[var(--pen,var(--mark))] mix-blend-multiply keep-color" style={{ ...penOf(p.topic), left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }} />
            })}
          </i>
      })}
    </div>
  )
})

const TILE: Record<Result, string> = {
  done: "light stamp-done bg-(--stamp)",
  progress: "light bg-(--jade-5)",
  reported: "light bg-(--sky-5)",
  review: "light bg-(--amber-5)",
  gap: "bg-card dark:bg-(--sand-6)",
  unsearched: "shadow-none! inset-ring-[1.5px] inset-ring-border dark:inset-ring-white/30",
}

type MarksProps = { ref: Ref<HTMLDivElement>; promises: CityPromise[]; plan: Plan; picked: number | null }

/** What is drawn for each promise by topic and by result: a slip of paper in its colour. Among the pages they wait unseen over their sentences, which they come from. */
function Marks({ ref, promises, plan, picked }: MarksProps) {
  const byId = useMemo(() => new Map(promises.map((p) => [p.id, p])), [promises])
  const onPages = plan.arrangement === "pages"
  return (
    <div ref={ref} aria-hidden="true" className={"pointer-events-none absolute inset-0"}>
      {[...plan.places].map(([id, { mark }]) => (
        <i
          key={id}
          // a promise's page comes back to its tile, or to its place among the pages
          data-home={onPages ? undefined : id}
          className={cn(
            "absolute top-0 left-0 origin-top-left keep-color rounded-[2px_2px_9px_2px/2px_2px_4px_2px] shadow-[0_1px_1px_#0000001a,0_6px_8px_-5px_#00000038] dark:shadow-none dark:brightness-92",
            onPages && "bg-white opacity-0",
            plan.arrangement === "topics" && (topicLook(byId.get(id)!.topic) === OTHER ? "bg-card dark:bg-(--sand-6)" : "light bg-(--note)"),
            plan.arrangement === "results" && TILE[byId.get(id)!.result],
            !onPages && id === picked && "outline-[2.5px] outline-offset-1 outline-foreground",
          )}
          style={{ "--note": plan.arrangement === "topics" ? topicLook(byId.get(id)!.topic).color : undefined, width: mark.width, height: mark.height, transform: `translate(${mark.x}px,${mark.y}px)` } as CSSProperties}
        />
      ))}
    </div>
  )
}

function GroupNames({ plan, linked }: { plan: Plan; linked: boolean }): ReactNode {
  return (
    <AnimatePresence>
      {plan.groups.map((g) => {
        const Icon = plan.arrangement === "topics" ? topicLook(g.key).icon : null
        return (
          <motion.p
            key={`${plan.arrangement} ${g.key}`}
            // the links over the groups say it then
            aria-hidden={linked || undefined}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 0.25 } }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            className="absolute flex h-7 items-center gap-1.75 text-base whitespace-nowrap narrow:text-sm"
            style={{ left: g.x, top: g.y, maxWidth: g.width }}
          >
            {Icon && <Icon className="size-4 shrink-0" strokeWidth={2.2} aria-hidden="true" />}
            <b title={g.label} className="truncate font-[650] tracking-[-0.025em]">{g.label}</b>
            <span className="text-muted-foreground">{g.ids.length}</span>
            {linked && <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
          </motion.p>
        )
      })}
    </AnimatePresence>
  )
}
