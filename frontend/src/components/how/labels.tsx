import type { ReactNode } from "react"
import { motion, useReducedMotionConfig } from "motion/react"

import { Clip } from "@/components/site/clip"
import { SectionHeading } from "@/components/site/section-heading"
import { Stamp } from "@/components/site/stamp"
import { IN_SIGHT, LIFT } from "@/lib/motion"
import { resultWording, type Result } from "@/lib/results"

const LABELS: { result: Result; color?: string; tilt: number; says: string }[] = [
  { result: "done", tilt: -4, says: "A person read the sources and decided it’s all done." },
  { result: "progress", tilt: 3, says: "A source shows work on it, maybe only a part." },
  { result: "reported", color: "var(--sky-5)", tilt: -2, says: "The council’s own report says so. We found nothing else." },
  { result: "review", color: "var(--amber-4)", tilt: 4, says: "Something might fit. Nobody has read it yet." },
  { result: "gap", color: "var(--sand-5)", tilt: -3, says: "We found nothing. It may still have happened." },
]

/** What each result means, stamped into a book. */
export function Labels() {
  return (
    <section aria-labelledby="labels" className="mb-27.5 narrow:mb-16">
      <SectionHeading id="labels" title="What the results mean">Every promise we’ve searched for gets one.</SectionHeading>
      <div className="relative mx-auto max-w-230">
        <Clip at={88} />
        <dl className="panel px-10 py-4 narrow:px-5.5">
          {LABELS.map(({ result, color, tilt, says }) => (
            <div key={result} className="grid grid-cols-[24rem_1fr] items-center gap-8 border-dashed py-6 not-last:border-b-2 narrow:grid-cols-1 narrow:gap-4 narrow:py-5">
              <dt className="justify-self-center narrow:justify-self-start">
                <Stamped tilt={tilt}><ResultStamp result={result} color={color} /></Stamped>
              </dt>
              <dd className="font-hand text-2xl leading-snug narrow:text-xl">{says}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

function ResultStamp({ result, color }: { result: Result; color?: string }) {
  const { icon: Icon, label } = resultWording(result)
  return (
    <Stamp color={color} done={result === "done"} className="px-4 py-2.5 text-2xl narrow:text-lg">
      <Icon className="size-5.5 shrink-0" strokeWidth={2.8} aria-hidden="true" />
      {label}
    </Stamp>
  )
}

/** Comes down on the paper once it is in sight. */
function Stamped({ tilt, children }: { tilt: number; children: ReactNode }) {
  const rest = { scale: 1, opacity: 1, rotate: tilt }
  const falling = useReducedMotionConfig() ? { initial: false as const, animate: rest } : { initial: { scale: 1.25, opacity: 0, rotate: tilt }, whileInView: rest, viewport: IN_SIGHT }
  return <motion.div {...falling} transition={LIFT}>{children}</motion.div>
}
