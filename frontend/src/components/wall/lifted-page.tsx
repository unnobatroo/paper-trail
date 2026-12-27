import { useEffect, type Ref } from "react"
import { motion, useSpring } from "motion/react"

import { SourceText } from "@/components/bilingual"
import { ContractNote } from "@/components/evidence-bits"
import { Glass } from "@/components/glass"
import { Paper } from "@/components/paper/paper"
import { Stamp } from "@/components/site/stamp"
import type { CityPromise } from "@/lib/promises"
import { resultWording } from "@/lib/results"
import { NARROW, type Plan } from "@/lib/wall/arrange"
import { LIFT, TRAIL } from "@/lib/motion"

const SIZE = { width: 236, narrow: 168, ratio: 1.4145 }
const BESIDE = 14

/** Over its page on the wall; beside its tile when the wall is in groups. Always within the wall. */
function placeFor(promise: CityPromise, plan: Plan, wallWidth: number, width: number) {
  const height = width * SIZE.ratio
  const onPage = plan.arrangement === "pages" && plan.page
  const base = onPage ? onPage(promise.page) : plan.places.get(promise.id)!.target
  const wanted = onPage ? base.x + base.width / 2 - width / 2 : base.x + base.width + BESIDE
  const otherwise = onPage ? wallWidth - width : base.x - width - BESIDE
  return {
    x: wanted + width > wallWidth ? otherwise : Math.max(0, wanted),
    y: Math.max(-40, Math.min(base.y + base.height / 2 - height / 2, plan.height - height + 10)),
  }
}

/** On the dark glass of its label, whatever the theme. */
const RESULT_COLOR = { progress: "text-success", reported: "text-(--sky-11)", review: "text-mark", gap: "text-muted-foreground", unsearched: "text-muted-foreground" }

type Props = { promise: CityPromise; plan: Plan; wallWidth: number; sheetRef: Ref<HTMLDivElement> }

/** The page pointed at, picked up off the wall: one sheet that glides from place to place. */
export function LiftedPage({ promise, plan, wallWidth, sheetRef }: Props) {
  const width = wallWidth < NARROW ? SIZE.narrow : SIZE.width
  const place = placeFor(promise, plan, wallWidth, width)
  const x = useSpring(place.x, TRAIL)
  const y = useSpring(place.y, TRAIL)
  useEffect(() => {
    x.set(place.x)
    y.set(place.y)
  }, [place.x, place.y, x, y])

  return (
    <motion.div
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 z-8"
      style={{ x, y, width }}
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.2 } }}
      transition={LIFT}
    >
      <div ref={sheetRef} className="relative paper page-shape shadow-[0_0_0_1px_#0002,0_30px_50px_-14px_#00000080,0_8px_16px_#0000002e]">
        <Paper key={promise.id} promise={promise} large stroke={{ drawn: true, fresh: true, delay: 0.2, duration: 0.8 }} />
      </div>
      <div className="dark absolute isolate inset-[auto_0.5rem_0.5rem] grid gap-0.75 rounded-lg px-3 py-2.25 text-sm leading-tight text-white">
        <Glass radius={12} frosted className="[--tint:var(--ink)]" />
        <SourceText className="line-clamp-2 font-[620]">{promise.title}</SourceText>
        {promise.result === "done"
          ? <Stamp small done className="m-0.75 justify-self-start">{resultWording("done").label}</Stamp>
          : <span className={`text-[0.8125rem] ${RESULT_COLOR[promise.result]}`}>{resultWording(promise.result).label}</span>}
        {promise.row.contract_changed && <ContractNote className="text-[0.8125rem]" />}
      </div>
    </motion.div>
  )
}
