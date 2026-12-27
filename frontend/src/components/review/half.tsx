import { useEffect, type ReactNode } from "react"
import { AnimatePresence, motion, useIsPresent, usePresenceData, useReducedMotionConfig } from "motion/react"
import { ArrowUpRightIcon } from "lucide-react"

import { Clip } from "@/components/site/clip"
import { RubberStamp, STAMPING, Stamp } from "@/components/site/stamp"
import { KeysWait } from "@/hooks/use-shortcut"
import { STAMP_STAYS, SLIDES_AWAY, type VerdictStamp } from "@/lib/verdict-stamp"
import { cn } from "@/lib/utils"

type DeskStackProps = {
  id: string | undefined
  /** On the pair that was just decided. Without one, what is left makes room at once. */
  stamp: VerdictStamp | null
  /** Changes when the reviewer doesn't wait for the stamp: what is leaving is dropped. */
  turn: number
  /** It was called in a moment ago and takes no keys yet. */
  hurried: boolean
  /** What was stamped is gone, and the next one is there. */
  onGone: () => void
  /** The desk itself went, maybe with a stamp still on it. Stays the same function. */
  onCleared: () => void
  children: ReactNode
}

/** One after the other on the desk, never two at once: the pair that was decided shows its stamp, then the next takes its place. */
export function DeskStack({ id, stamp, turn, hurried, onGone, onCleared, children }: DeskStackProps) {
  useEffect(() => onCleared, [onCleared])
  return (
    <AnimatePresence key={turn} mode="wait" initial={false} custom={stamp} onExitComplete={onGone}>
      {id !== undefined && <OnTop key={id}><KeysWait value={hurried}>{children}</KeysWait></OnTop>}
    </AnimatePresence>
  )
}

/** What is leaving can no longer be read out, reached or pressed. */
function OnTop({ children }: { children: ReactNode }) {
  const present = useIsPresent()
  return (
    <motion.div aria-hidden={!present} inert={!present} className="size-full" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
      {children}
      {/* on a phone the halves are taller than the screen, so the stamp comes down on what is in view */}
      <Verdict className="fixed inset-x-0 bottom-52 hidden compact:block" />
    </motion.div>
  )
}

const LEAVES = { opacity: 0, y: -14, transition: { duration: SLIDES_AWAY, delay: STAMP_STAYS } }

/** The stamp coming down on what was just decided. */
function Verdict({ className }: { className?: string }) {
  const still = useReducedMotionConfig()
  const present = useIsPresent()
  const stamp = usePresenceData() as VerdictStamp | null
  if (present || !stamp) return null
  return (
    <motion.div className={cn("z-4", className)} exit={LEAVES}>
      {!still && <RubberStamp />}
      <motion.div className="absolute right-7.5 bottom-8.5 z-4 -rotate-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: still ? 0 : STAMPING.inked, duration: 0.01 }}>
        <Stamp color={stamp.color}>{stamp.label}</Stamp>
      </motion.div>
    </motion.div>
  )
}

type HalfProps = {
  /** The left one is held by a clip where they lie side by side. */
  side: "left" | "right"
  labelledBy: string
  /** The line at its top: whose page it is, which one of several, and the way there. */
  bar?: { title: string; aside?: string; href?: string; picker?: ReactNode }
  /** What is pictured above the words. */
  picture?: ReactNode
  /** What stays above the words while they scroll. */
  head?: ReactNode
  /** The stamp comes down on this half. */
  stamped?: boolean
  className?: string
  children?: ReactNode
}

/** Half of what is compared on the desk. */
export function Half({ side, labelledBy, bar, picture, head, stamped = false, className, children }: HalfProps) {
  const stamp = usePresenceData() as VerdictStamp | null
  return (
    <motion.section
      aria-labelledby={labelledBy}
      exit={stamp ? LEAVES : undefined}
      className={cn("relative flex min-h-0 min-w-0 flex-col panel", className)}
    >
      {/* it has only the gap under the menu bar */}
      {side === "left" && <Clip at={34} className="[--mm:1.05px] narrow:[--mm:1.05px] @max-[44rem]:hidden compact:hidden" />}
      {bar && <TitleBar {...bar} />}
      {picture}
      {head && <div className="flex shrink-0 flex-col gap-2.5 px-6.5 pt-5 pb-1 compact:px-4.5 compact:pt-4">{head}</div>}
      {/* it scrolls, so the keyboard has to reach it */}
      {children && <div role="group" aria-labelledby={labelledBy} tabIndex={0} className={cn("relative flex min-h-0 flex-col gap-3 pane focus-visible:-outline-offset-3 px-6.5 pt-5 pb-6 compact:px-4.5 compact:pt-4 compact:pb-5", !picture && "flex-1", head && "pt-3 compact:pt-3")}>{children}</div>}
      {stamped && <Verdict className="absolute inset-x-0 bottom-0 compact:hidden" />}
    </motion.section>
  )
}

function TitleBar({ title, aside, href, picker }: NonNullable<HalfProps["bar"]>) {
  return (
    <div className="flex h-10.5 shrink-0 items-center gap-1.75 rounded-t-[inherit] border-b pr-1.5 pl-3.5">
      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{title}</span>
      {aside && <span className="pr-2 text-sm text-muted-foreground tabular-nums">{aside}</span>}
      {picker}
      {href && (
        <a href={href} target="_blank" rel="noreferrer" aria-label="Open the source in a new tab" title="Open the source" className="grid size-8 place-items-center rounded-full hover:bg-soft pointer-coarse:size-10.5">
          <ArrowUpRightIcon className="size-4.5" aria-hidden="true" />
        </a>
      )}
    </div>
  )
}

/** The small line over what a half is about: "The promise, page 34", and at its end what sort it is and what to do about it. */
export function HalfName({ id, aside, children }: { id: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-muted-foreground">
      <h2 id={id} className="text-base font-semibold">{children}</h2>
      {aside && <div className="ml-auto flex flex-wrap items-center justify-end gap-x-3.5 gap-y-3.5 text-sm">{aside}</div>}
    </div>
  )
}

/** What a half is about, in its own words. The promise's takes the focus after a decision. */
export function HalfTitle({ takesFocus = false, children }: { takesFocus?: boolean; children: ReactNode }) {
  const present = useIsPresent()
  return (
    <h3 data-detail-title={takesFocus && present ? "" : undefined} tabIndex={takesFocus ? -1 : undefined} className="text-2xl leading-tight font-bold tracking-[-0.035em] outline-none">
      {children}
    </h3>
  )
}
