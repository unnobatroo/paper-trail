import { useRef } from "react"
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react"
import { RssIcon } from "lucide-react"

import { LATEST_CHANGES, useChanges } from "@/api/hooks"
import mug from "@/assets/objects/mug.webp"
import tram from "@/assets/objects/tram.webp"
import { ChangeEntry } from "@/components/changes/change-entry"
import { Highlight } from "@/components/site/highlight"
import { Failed } from "@/components/site/moment"
import { Notice } from "@/components/site/notice"
import { buttonVariants } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { byDay, type Change } from "@/lib/changes"
import { cn } from "@/lib/utils"

/** Everything that happened to the sources on record, the newest first. */
export function ChangesPage() {
  const { data: changes, isError, refetch } = useChanges()
  if (!changes && isError) return <Failed onRetry={() => void refetch()} />
  return (
    <div className={cn("mx-auto w-full max-w-[55rem] px-6 pt-30 narrow:px-4.5 narrow:pt-23", changes?.length === 0 ? "pb-4" : "pb-25 narrow:pb-17.5", !changes && "min-h-dvh")}>
      <div className="mb-14 grid justify-items-start gap-4.5 narrow:mb-9.5">
        <h1 tabIndex={-1} className="text-[clamp(2.75rem,6vw,5.25rem)] leading-none font-[660] tracking-[-0.06em] outline-none">What <Highlight>changed</Highlight></h1>
        <p className="max-w-[32em] text-xl leading-[1.4] text-balance text-foreground/80">Everything we add, correct or take back, in the open.</p>
        <a href={FEED} className={buttonVariants({ variant: "secondary", size: "pill" })}><RssIcon strokeWidth={2.3} aria-hidden="true" />Follow the feed</a>
      </div>
      {/* the heading is there from the start, and keeps the focus it got. the footer waits out of sight, so nothing pushes it */}
      {!changes ? <Skeleton role="status" aria-label="Loading what changed" className="h-80 rounded-[1.125rem]" /> : changes.length > 0 ? <Stream changes={changes} /> : <Notice title="Nothing has changed yet." picture={mug}><p>Each source shows up here on the day it is added, corrected or taken back.</p></Notice>}
      {changes?.length === LATEST_CHANGES && <p className="mt-8 text-muted-foreground">These are the latest {LATEST_CHANGES}. <a href={FEED} className="underline underline-offset-3">The feed</a> has the older ones.</p>}
    </div>
  )
}

const FEED = "/api/feed.xml"

/** The days along a marker line, which a tram draws as the reader goes down. */
function Stream({ changes }: { changes: Change[] }) {
  const list = useRef<HTMLDivElement>(null)
  const still = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: list, offset: ["start 75%", "end 65%"] })
  const drawn = useSpring(scrollYProgress, { stiffness: 220, damping: 34 })
  const undrawn = useTransform(drawn, (v) => `${(v - 1) * 100}%`)
  return (
    <div ref={list} className="relative pl-16 narrow:pl-11.5">
      <span aria-hidden="true" className="absolute top-3 bottom-0 left-4.5 w-3 overflow-clip rounded-full narrow:left-3 narrow:w-2.25">
        <motion.i style={{ y: still ? 0 : undrawn }} className="block size-full rounded-full bg-mark" />
      </span>
      {/* as tall as the line and moved with it, so it rides at its end without a layout */}
      <motion.span aria-hidden="true" style={{ y: still ? "-100%" : undrawn }} className="pointer-events-none absolute top-3 bottom-0 left-6 z-2 narrow:left-4">
        <img src={tram} alt="" className="absolute bottom-0 left-0 w-16 max-w-none -translate-x-1/2 translate-y-[30%] rotate-135 drop-shadow-[0_6px_5px_#0004] narrow:w-12.5" />
      </motion.span>
      {byDay(changes).map(([day, ofDay]) => (
        <section key={day} className="mt-10 grid gap-3 first-of-type:mt-0">
          <h2 className="mb-0.5 font-[600] text-muted-foreground"><time dateTime={ofDay[0].happened_at}>{day}</time></h2>
          {ofDay.map((change) => (
            <motion.div
              key={change.id}
              initial={still ? false : { opacity: 0, x: 40 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ type: "spring", stiffness: 260, damping: 28 }}
            >
              <ChangeEntry change={change} />
            </motion.div>
          ))}
        </section>
      ))}
    </div>
  )
}
