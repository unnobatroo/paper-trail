import { Thing } from "@/components/site/thing"
import { cn } from "@/lib/utils"

/** The same part of it lies on the paper at every edge. */
const SIDES = {
  top: "top-0 left-9 -translate-y-[66.5%]",
  left: "top-1/2 left-0 -translate-x-[96.3%] -translate-y-1/2 -rotate-90",
  right: "top-1/2 left-full -translate-x-[3.7%] -translate-y-1/2 rotate-90",
}

/** Holds a note at an edge: the picture leaves out the loop that is behind the paper. A note is a sticky note seen from close by, so its clip is larger than on the desk. */
export function PaperClip({ side = "top", className }: { side?: keyof typeof SIDES; className?: string }) {
  return <Thing name="paperclip" className={cn("absolute z-4 [--mm:0.19rem]", SIDES[side], className)} />
}
