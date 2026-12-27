import type { ComponentProps, ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * What everything on a page sits in. A section: name it with `aria-labelledby` when it has a
 * heading, and it becomes a landmark.
 */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section data-slot="card" className={cn("layer-card flex min-w-0 flex-col gap-3.5 p-4.5 max-sm:p-4", className)} {...props} />
}

type CardTitleProps = {
  id?: string
  icon?: LucideIcon
  children: ReactNode
  /** An InfoTip, when the title needs explaining. */
  info?: ReactNode
  /** What stands at the other end of the line: a count, a page, a date. */
  aside?: ReactNode
  className?: string
}

/** A card's heading: its name, with an icon unless what is under it has some. */
export function CardTitle({ id, icon: Icon, children, info, aside, className }: CardTitleProps) {
  return (
    <div className={cn("flex min-h-6 flex-wrap items-center justify-between gap-x-4 gap-y-2", className)}>
      <div className="flex min-w-0 items-center gap-2">
        {Icon && <Icon className="size-4.5 shrink-0 text-primary" aria-hidden="true" />}
        <h2 id={id} className="type-head min-w-0">{children}</h2>
        {info}
      </div>
      {aside && <div className="text-muted-foreground">{aside}</div>}
    </div>
  )
}
