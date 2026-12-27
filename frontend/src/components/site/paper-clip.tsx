import { Thing } from "@/components/site/thing"
import { cn } from "@/lib/utils"

/** Holds a note at its upper edge: the picture leaves out the loop that is behind the paper. A note is a sticky note seen from close by, so its clip is larger than on the desk. */
export function PaperClip({ className }: { className?: string }) {
  return <Thing name="paperclip" className={cn("absolute top-0 left-9 z-4 -translate-y-[66.5%] [--mm:0.19rem]", className)} />
}
