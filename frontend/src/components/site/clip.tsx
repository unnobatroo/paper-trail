import { Thing } from "@/components/site/thing"
import { cn } from "@/lib/utils"

type Props = {
  /** How far along the edge it sits, in percent from the left. */
  at?: number
  /** Holds a page of the strategy, clear of what stands over it. */
  small?: boolean
  /** `--mm` in here makes it fit a page that is drawn small. */
  className?: string
}

/** A binder clip on the upper edge of a sheet. Only the lower part of its body lies on the sheet, so it covers little of it. */
export function Clip({ at = 50, small = false, className }: Props) {
  return <Thing name="clip" style={{ left: `${at}%` }} className={cn("absolute top-0 z-4 -translate-x-1/2 -translate-y-[78%] [--mm:1.5px] narrow:[--mm:1.15px] drop-shadow-near dark:brightness-150", small && "[--mm:1.3px]", className)} />
}
