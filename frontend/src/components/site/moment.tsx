import type { ReactNode } from "react"
import { motion, useReducedMotionConfig } from "motion/react"
import { RotateCwIcon } from "lucide-react"

import { Highlight } from "@/components/site/highlight"
import { Mascot } from "@/components/site/mascot"
import { Thing } from "@/components/site/thing"
import { Button } from "@/components/ui/button"
import type { ThingName } from "@/lib/things"
import { FADE, LAND, NEXT } from "@/lib/motion"
import { cn } from "@/lib/utils"

type Props = {
  title: ReactNode
  text: string
  /** A thing from the desk beside the character, which is lost then. */
  thing?: ThingName
  role?: "status" | "alert"
  /** The footer waits until the page is there. */
  loading?: boolean
  children: ReactNode
}

/** A whole page for when there is no page to show. It fills what the header and footer leave. */
function Moment({ title, text, thing, role, loading, children }: Props) {
  return (
    <div role={role} data-one-screen="" data-loading={loading} className="grid grid-cols-1 content-center justify-items-center gap-3 px-6 pt-16 pb-6 text-center">
      <div aria-hidden="true" className="relative mb-2 grid h-47.5 w-80 place-items-center">
        <BlankSheet x={-86} y={12} tilt={-9} order={0} />
        <BlankSheet x={86} y={16} tilt={8} order={1} />
        <Mascot size={124} mood={thing ? "lost" : "calm"} className="z-1" />
        {thing && <Thrown x={104} y={58} tilt={0} order={2} className="z-2"><Thing name={thing} className="drop-shadow-lying" /></Thrown>}
      </div>
      <h1 tabIndex={-1} className="page-title">{title}</h1>
      <p className="text-[1.1875rem] text-foreground/80">{text}</p>
      {children}
    </div>
  )
}

type ThrownProps = { x: number; y: number; tilt: number; order: number; className?: string; children?: ReactNode }

/** Comes flying in from its own side of the desk. */
function Thrown({ x, y, tilt, order, className, children }: ThrownProps) {
  const still = useReducedMotionConfig()
  return (
    <motion.span className={cn("absolute", className)} initial={still ? false : { x: x * 1.6, y: y - 50, rotate: tilt * 1.5, opacity: 0 }} animate={{ x, y, rotate: tilt, opacity: 1 }} transition={{ ...LAND, delay: order * NEXT, opacity: { ...FADE, delay: order * NEXT } }}>
      {children}
    </motion.span>
  )
}

function BlankSheet(spot: ThrownProps) {
  return (
    <Thrown {...spot} className="light grid w-28 paper page-shape content-start gap-2.25 px-3.5 py-4 *:h-1.25 *:rounded-full *:bg-black/10">
      <i /><i /><i className="bg-mark!" /><i /><i className="w-3/5" />
    </Thrown>
  )
}

export function Loading() {
  return (
    <Moment role="status" loading title="Loading" text="One moment.">
      <span aria-hidden="true" className="mt-2 h-3.5 w-45 overflow-clip rounded-full bg-soft">
        <i className="block size-full origin-left animate-stroke rounded-full bg-mark" />
      </span>
    </Moment>
  )
}

export function Failed({ onRetry }: { onRetry: () => void }) {
  return (
    <Moment role="alert" thing="mug" title={<>We couldn’t <Highlight>load this</Highlight></>} text="The server didn’t answer. Try again in a moment.">
      <Button size="pill" className="mt-3.5" onClick={onRetry}><RotateCwIcon aria-hidden="true" />Try again</Button>
    </Moment>
  )
}
