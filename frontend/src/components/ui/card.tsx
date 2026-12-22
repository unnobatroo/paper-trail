import type { ComponentProps } from "react"

import { cn } from "@/lib/utils"

/**
 * What every block of text on a panel sits in, so none is left on the bare panel. A section: name
 * it with `aria-labelledby` when it has a heading, and it becomes a landmark.
 */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section data-slot="card" className={cn("layer-surface flex min-w-0 flex-col gap-4 p-5", className)} {...props} />
}
