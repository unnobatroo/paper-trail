import { Thing } from "@/components/site/thing"
import { cn } from "@/lib/utils"

type Props = {
  /** How far along the edge it sits, in percent from the left. */
  at?: number
  /** `--mm` in here makes it fit a page that is drawn small. */
  className?: string
}

/** A binder clip on the upper edge of a sheet. Only the lower part of its body lies on the sheet, so it covers little of it. One size everywhere. */
export function Clip({ at = 50, className }: Props) {
  return <Thing name="clip" style={{ left: `${at}%` }} className={cn("absolute top-0 z-4 -translate-x-1/2 -translate-y-[78%] [--mm:0.08125rem] narrow:[--mm:0.072rem] drop-shadow-near dark:brightness-150", className)} />
}
