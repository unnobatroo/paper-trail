import type { ReactNode } from "react"
import { motion, useReducedMotionConfig } from "motion/react"

import { SectionHeading } from "@/components/site/section-heading"
import { Stamp } from "@/components/site/stamp"
import { LIFT } from "@/lib/motion"
import { resultWording, type Result } from "@/lib/results"

const LABELS: { result: Result; color?: string; tilt: number; says: string }[] = [
  { result: "done", tilt: -4, says: "A person read the sources and decided that the whole promise is done." },
  { result: "progress", tilt: 3, says: "A source shows that something was done, though it may only be a part of it." },
  { result: "reported", color: "var(--sky-5)", tilt: -2, says: "The council’s own report says so, and we found nothing else to back it up." },
  { result: "review", color: "var(--amber-4)", tilt: 4, says: "We found something that might fit, but nobody has checked it yet." },
  { result: "gap", color: "var(--sand-5)", tilt: -3, says: "We looked and didn’t find anything, which doesn’t mean it never happened." },
]

/** What each result means, stamped into a book. */
export function Labels() {
  return (
    <section aria-labelledby="labels" className="mb-27.5 narrow:mb-16">
      <SectionHeading id="labels" title="What the results mean">Every promise we’ve searched for has one of these on it.</SectionHeading>
      <dl className="panel mx-auto max-w-230 px-10 py-4 narrow:px-5.5">
        {LABELS.map(({ result, color, tilt, says }) => (
          <div key={result} className="grid grid-cols-[24rem_1fr] items-center gap-8 border-dashed py-6 not-last:border-b-2 narrow:grid-cols-1 narrow:gap-4 narrow:py-5">
            <dt className="justify-self-center narrow:justify-self-start">
              <Stamped tilt={tilt}><ResultStamp result={result} color={color} /></Stamped>
            </dt>
            <dd className="font-hand text-[1.3125rem] leading-[1.35] narrow:text-[1.1875rem]">{says}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function ResultStamp({ result, color }: { result: Result; color?: string }) {
  const { icon: Icon, label } = resultWording(result)
  return (
    <Stamp color={color} done={result === "done"} className="px-4 py-2.5 text-[1.3125rem] narrow:text-[1.125rem]">
      <Icon className="size-5.5 shrink-0" strokeWidth={2.8} aria-hidden="true" />
      {label}
    </Stamp>
  )
}

/** Comes down on the paper once it is in sight. */
function Stamped({ tilt, children }: { tilt: number; children: ReactNode }) {
  const rest = { scale: 1, opacity: 1, rotate: tilt }
  const falling = useReducedMotionConfig() ? { initial: false as const, animate: rest } : { initial: { scale: 1.25, opacity: 0, rotate: tilt }, whileInView: rest, viewport: { once: true, amount: 0.6 } }
  return <motion.div {...falling} transition={LIFT}>{children}</motion.div>
}
