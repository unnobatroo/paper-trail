import { Thing } from "@/components/site/thing"
import { cn } from "@/lib/utils"

/** Holds a note at its upper edge: one loop lies before the paper, and the picture leaves out the one behind it. It keeps to the margin, where there is nothing to press. */
export function PaperClip({ className }: { className?: string }) {
  return <Thing name="paperclip" className={cn("absolute top-0 left-1.5 z-4 -translate-y-[29.8%]", className)} />
}
