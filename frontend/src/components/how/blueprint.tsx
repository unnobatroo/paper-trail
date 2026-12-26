import { useContext, useRef } from "react"
import { motion, useTransform, type MotionValue } from "motion/react"

import type { DOODLES } from "@/assets/doodles"
import { Clip } from "@/components/site/clip"
import { Doodle } from "@/components/site/doodle"
import { SectionHeading } from "@/components/site/section-heading"
import { Sketch } from "@/components/site/sketch"
import { useScrolled } from "@/hooks/use-scrolled"
import { StrategyMapContext } from "@/lib/strategy-map"
import { cn } from "@/lib/utils"

type Part = {
  doodle: keyof typeof DOODLES
  name: string
  note: string
  /** Where it lies on a wide sheet, and which way the arrow to the next part points there. */
  place: string
  arrow?: "right" | "down" | "left"
  person?: true
}

const PARTS: Part[] = [
  { doodle: "pdf", name: "The strategy", note: "a PDF", place: "col-start-1 row-start-1", arrow: "right" },
  { doodle: "bot", name: "AI reads it", note: "and copies out possible promises", place: "col-start-2 row-start-1", arrow: "right" },
  { doodle: "list", name: "Quote check", note: "is the sentence really on the page?", place: "col-start-3 row-start-1", arrow: "right" },
  { doodle: "user", name: "A person", note: "is it a promise?", place: "col-start-4 row-start-1", arrow: "down", person: true },
  { doodle: "search", name: "The search", note: "official websites only", place: "col-start-4 row-start-2", arrow: "left" },
  { doodle: "user", name: "A person again", note: "does this source show it?", place: "col-start-3 row-start-2", arrow: "left", person: true },
  { doodle: "drawer", name: "The record", note: "what this site shows", place: "col-start-2 row-start-2" },
]

const EACH = 1 / (PARTS.length + 1) // how much of the way each part takes
const ARROW = { right: "top-1/2 left-full -translate-y-1/2", left: "top-1/2 right-full -translate-y-1/2 rotate-180", down: "top-full left-1/2 mt-5.5 -translate-x-1/2 rotate-90 origin-center" }

/** The whole site as a drawing: every part a promise passes on its way to the record. */
export function Blueprint() {
  const sheet = useRef<HTMLDivElement>(null)
  const pages = useContext(StrategyMapContext)?.pages
  const built = useScrolled(sheet, "0 0.85", "1 0.95")

  return (
    <section aria-labelledby="blueprint" className="mb-27.5 narrow:mb-16">
      <SectionHeading id="blueprint" title="The steps">AI does the reading and the searching, but only a person decides what counts.</SectionHeading>
      <div ref={sheet} className="light blueprint relative mt-14 narrow:mt-11 rounded-[3px] p-4 shadow-paper narrow:p-3">
        <Clip at={24} />
        <div className="border-2 border-white/70 px-9 pt-14 pb-7 narrow:px-4 narrow:pt-10 narrow:pb-4">
          <ol className="grid grid-cols-4 gap-x-15 gap-y-17 narrow:grid-cols-1 narrow:gap-y-9">
            {PARTS.map((part, i) => <PartOf key={part.name} part={i === 0 && pages ? { ...part, note: `a PDF of ${pages} pages` } : part} order={i} built={built} />)}
            <li aria-hidden="true" className="col-start-1 row-start-2 self-center font-hand text-[1.1875rem] leading-[1.35] text-mark narrow:hidden">
              Yellow = a person.
              <br />
              Nothing gets into the record without one.
            </li>
          </ol>
          <div className="mt-11 flex items-end justify-between gap-6 narrow:mt-7">
            <p className="hidden font-hand text-base leading-tight text-mark narrow:block">Yellow = a person. Nothing gets into the record without one.</p>
            <dl aria-hidden="true" className="ml-auto grid grid-cols-3 border-2 border-white/70 font-hand text-sm *:px-3.5 *:py-1.5 *:not-first:border-l-2 *:not-first:border-white/70 narrow:hidden">
              <div>Paper Trail</div>
              <div>Sheet 1 of 1</div>
              <div>Not to scale</div>
            </dl>
          </div>
        </div>
      </div>
    </section>
  )
}

/** One part: it comes in loose, its outline is drawn once it is in place, then the arrow to the next one. */
function PartOf({ part: { doodle, name, note, place, arrow, person }, order: i, built }: { part: Part; order: number; built: MotionValue<number> }) {
  const at = i * EACH
  const loose = useTransform(built, [at, at + EACH], [1, 0])
  const x = useTransform(loose, (l) => l * (i % 2 ? 20 : -20))
  const y = useTransform(loose, (l) => l * (i % 3 ? 26 : -22))
  const rotate = useTransform(loose, (l) => l * (i % 2 ? 3 : -3))
  const outline = useTransform(built, [at + EACH * 0.6, at + EACH * 1.4], [0, 1])
  const onward = useTransform(built, [at + EACH * 1.2, at + EACH * 1.8], [0, 1])
  return (
    <li className={cn("relative min-h-43 narrow:col-auto narrow:row-auto narrow:min-h-23", place)}>
      <Sketch stretch width={200} height={170} seed={i + 3} drawn={outline} strokeWidth={person ? 3 : 1.8} className={cn("absolute inset-0 size-full", person && "text-mark")} draw={(p, s) => [p.rectangle(3, 3, 194, 164, s)]} />
      <motion.div style={{ x, y, rotate }} className="grid size-full content-center justify-items-center gap-1 px-3 py-4 text-center narrow:grid-cols-[3.5rem_1fr] narrow:justify-items-start narrow:gap-x-4 narrow:gap-y-0 narrow:px-4 narrow:py-3 narrow:text-left">
        <Doodle name={doodle} className={cn("mb-1.5 h-11 max-w-14 narrow:row-span-2 narrow:mb-0 narrow:h-10 narrow:place-self-center", person && "text-mark")} />
        <b className="font-hand text-[1.3125rem] leading-tight font-normal">{name}</b>
        <span className="font-hand text-base leading-[1.25] text-balance text-white/85">{note}</span>
      </motion.div>
      {arrow && (
        <>
          <Arrow drawn={onward} seed={i} className={cn("absolute w-15 narrow:hidden", ARROW[arrow])} />
          <Arrow drawn={onward} seed={i} className="absolute top-full left-11 hidden w-9 origin-center -translate-x-1/2 translate-y-2.5 rotate-90 narrow:block" />
        </>
      )}
    </li>
  )
}

function Arrow({ className, ...drawing }: { className: string; drawn: MotionValue<number>; seed: number }) {
  return <Sketch width={60} height={24} {...drawing} className={className} draw={(p, s) => [p.line(9, 12, 50, 12, s), p.linearPath([[41, 5], [51, 12], [41, 19]], { ...s, roughness: 0.7 })]} />
}
