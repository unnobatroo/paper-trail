import * as React from "react"
import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "field-sizing-content min-h-24 w-full resize-y supports-[field-sizing:content]:resize-none rounded-lg border border-input bg-card px-3 py-2 text-[1rem] transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 pointer-fine:text-base",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
