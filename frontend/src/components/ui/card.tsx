import type { ComponentProps, ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

/**
 * What every block of text on a panel sits in, so none is left on the bare panel. A section: name
 * it with `aria-labelledby` when it has a heading, and it becomes a landmark.
 */
export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section data-slot="card" className={cn("layer-surface flex min-w-0 flex-col gap-4 p-5", className)} {...props} />
}

type CardTitleProps = {
  id?: string
  icon: LucideIcon
  children: ReactNode
  /** An InfoTip, when the title needs explaining. */
  info?: ReactNode
  /** What stands at the other end of the line: a count, a button. */
  aside?: ReactNode
}

/** A card's heading: one step below the page's title, one above the headings inside the card. */
export function CardTitle({ id, icon: Icon, children, info, aside }: CardTitleProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className="layer-raised flex size-8 shrink-0 items-center justify-center rounded-lg text-brand-ink print:hidden">
          <Icon className="size-4" />
        </span>
        <h3 id={id} className="type-title min-w-0">{children}</h3>
        {info}
      </div>
      {aside}
    </div>
  )
}
