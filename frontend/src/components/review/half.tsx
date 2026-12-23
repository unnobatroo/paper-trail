import type { ReactNode } from "react"
import { AnimatePresence, motion, useIsPresent, usePresenceData, useReducedMotion } from "motion/react"
import { ArrowUpRightIcon } from "lucide-react"

import clip from "@/assets/objects/clip.webp"
import { RubberStamp, STAMPING, Stamp } from "@/components/site/stamp"
import { STAMP_STAYS, SLIDES_AWAY, type VerdictStamp } from "@/lib/verdict-stamp"
import { cn } from "@/lib/utils"

const SPRING = { type: "spring", stiffness: 300, damping: 30 } as const

/** Where each half comes from and goes to. Both are sheets, and the right one is held by a clip. */
const WAYS = {
  left: { from: { x: -60, y: 70, rotate: -5 }, lies: -0.7, to: { x: -140, y: 0, rotate: -7 } },
  right: { from: { x: 80, y: 90, rotate: 6 }, lies: 0.6, to: { x: 420, y: -60, rotate: 14 } },
}

/** One after the other on the desk: the pair that was decided leaves with its stamp, then the next one slides in. */
export function DeskStack({ id, stamp, children }: { id: number | undefined; stamp: VerdictStamp | null; children: ReactNode }) {
  return (
    <AnimatePresence mode="popLayout" custom={stamp}>
      {id !== undefined && <OnTop key={id}>{children}</OnTop>}
    </AnimatePresence>
  )
}

/** What is leaving can no longer be read out, reached or pressed. */
function OnTop({ children, ref }: { children: ReactNode; ref?: React.Ref<HTMLDivElement> }) {
  const present = useIsPresent()
  return (
    <div ref={ref} aria-hidden={!present} inert={!present} className={cn("size-full", !present && "z-1")}>
      {children}
      {/* on a phone the halves are taller than the screen, so the stamp comes down on what is in view */}
      <Verdict className="fixed inset-x-0 bottom-52 hidden compact:block" />
    </div>
  )
}

/** The stamp coming down on what was just decided. */
function Verdict({ className }: { className?: string }) {
  const still = useReducedMotion()
  const present = useIsPresent()
  const stamp = usePresenceData() as VerdictStamp | null
  if (present || !stamp) return null
  return (
    <motion.div className={cn("z-4", className)} exit={{ opacity: 0, transition: { duration: SLIDES_AWAY, delay: still ? 0.2 : STAMP_STAYS } }}>
      {!still && <RubberStamp />}
      <motion.div className="absolute right-7.5 bottom-8.5 z-4 -rotate-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: still ? 0 : STAMPING.inked, duration: 0.01 }}>
        <Stamp color={stamp.color}>{stamp.label}</Stamp>
      </motion.div>
    </motion.div>
  )
}

type HalfProps = {
  side: keyof typeof WAYS
  labelledBy: string
  /** The line at its top: whose page it is, and the way there. */
  bar?: { title: string; href?: string }
  /** What is pictured above the words. */
  picture?: ReactNode
  /** The stamp comes down on this half. */
  stamped?: boolean
  className?: string
  children?: ReactNode
}

/** Half of what is compared on the desk. */
export function Half({ side, labelledBy, bar, picture, stamped = false, className, children }: HalfProps) {
  const still = useReducedMotion()
  const stamp = usePresenceData() as VerdictStamp | null
  const { from, lies, to } = WAYS[side]
  const wait = stamp ? (still ? 0.2 : STAMP_STAYS) : 0
  return (
    <motion.section
      aria-labelledby={labelledBy}
      initial={still ? { opacity: 0 } : { ...from, opacity: 0 }}
      animate={{ x: 0, y: 0, rotate: lies, opacity: 1, transition: { ...SPRING, delay: wait + (side === "right" ? 0.05 : 0) } }}
      exit={{ ...(still ? {} : to), opacity: 0, transition: { duration: stamp || side === "right" ? SLIDES_AWAY : 0.2, delay: wait, ease: [0.5, 0, 0.9, 0.5] } }}
      className={cn("relative flex min-h-0 min-w-0 flex-col panel", className)}
    >
      {side === "right" && <img src={clip} alt="" className="pointer-events-none absolute -top-7.5 right-6.5 z-4 w-14.5 -rotate-27 drop-shadow-[0_3px_3px_#0004] dark:brightness-150 narrow:right-4 narrow:w-12.5" />}
      {bar && <TitleBar {...bar} />}
      {picture}
      {children && <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-6.5 pt-5 pb-6 compact:overflow-visible compact:px-4.5 compact:pt-4 compact:pb-5">{children}</div>}
      {stamped && <Verdict className="absolute inset-x-0 bottom-0 compact:hidden" />}
    </motion.section>
  )
}

function TitleBar({ title, href }: { title: string; href?: string }) {
  return (
    <div className="flex h-10.5 shrink-0 items-center gap-1.75 rounded-t-[inherit] border-b pr-22 pl-3.5">
      <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{title}</span>
      {href && (
        <a href={href} target="_blank" rel="noreferrer" aria-label="Open the source in a new tab" title="Open the source" className="grid size-8 place-items-center rounded-lg hover:bg-soft pointer-coarse:size-10.5">
          <ArrowUpRightIcon className="size-4.5" aria-hidden="true" />
        </a>
      )}
    </div>
  )
}

/** The small line over what a half is about: "The promise, page 34". */
export const HalfName = ({ id, children }: { id: string; children: ReactNode }) => <h2 id={id} className="text-base font-[600] text-muted-foreground">{children}</h2>

/** What a half is about, in its own words. The promise's takes the focus after a decision. */
export function HalfTitle({ takesFocus = false, children }: { takesFocus?: boolean; children: ReactNode }) {
  const present = useIsPresent()
  return (
    <h3 data-detail-title={takesFocus && present ? "" : undefined} tabIndex={takesFocus ? -1 : undefined} className="text-[1.3125rem] leading-[1.2] font-[650] tracking-[-0.035em] outline-none">
      {children}
    </h3>
  )
}
