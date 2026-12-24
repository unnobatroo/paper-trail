import { Progress as ProgressPrimitive } from "@base-ui/react/progress"

import { cn } from "@/lib/utils"

function Progress({ className, ...props }: ProgressPrimitive.Root.Props) {
  return (
    <ProgressPrimitive.Root data-slot="progress" className={cn("w-full", className)} {...props}>
      <ProgressPrimitive.Track data-slot="progress-track" className="h-1.5 w-full overflow-clip rounded-full bg-soft-strong">
        <ProgressPrimitive.Indicator data-slot="progress-indicator" className="h-full rounded-full bg-mark" />
      </ProgressPrimitive.Track>
    </ProgressPrimitive.Root>
  )
}

export { Progress }
