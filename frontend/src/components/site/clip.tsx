import { Thing } from "@/components/site/thing"
import { cn } from "@/lib/utils"

/** A binder clip on the upper edge of a sheet, in its middle unless placed elsewhere. Only the lower part of its body lies on the sheet, so it covers little of it. The small one holds a page of the strategy, clear of what stands over it. */
export function Clip({ small = false, className }: { small?: boolean; className?: string }) {
  return <Thing name="clip" className={cn("absolute top-0 left-1/2 z-4 -translate-x-1/2 -translate-y-[78%] drop-shadow-near dark:brightness-150", small && "left-1/3 [--mm:0.85px]", className)} />
}
