import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { cn } from "@/lib/utils"

type Props = {
  icon: LucideIcon
  title: string
  /** Whether the trail got this far: the step and the line under it are filled in. */
  reached?: boolean
  /** An InfoTip, when the step needs explaining. */
  info?: ReactNode
  /** When, where or how many, at the end of the line. */
  aside?: ReactNode
  children?: ReactNode
}

/** One step of the trail: its mark on the line, its name, and what backs it. */
export function TrailStep({ icon: Icon, title, reached = false, info, aside, children }: Props) {
  return (
    <li
      className={cn(
        "relative grid grid-cols-[2.125rem_minmax(0,1fr)] gap-x-3.5 pb-5.5 last:pb-0",
        "before:absolute before:top-8.5 before:bottom-0 before:left-4 before:w-0.5 before:bg-border last:before:hidden forced-colors:before:bg-[CanvasText]",
        reached && "before:bg-primary",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-8.5 place-items-center rounded-[0.6875rem] forced-colors:border",
          reached ? "bg-primary text-primary-foreground" : "border-2 text-muted-foreground",
        )}
      >
        <Icon className="size-4.5" />
      </span>
      <div className="flex min-w-0 flex-col gap-2">
        <div className="flex min-h-8.5 flex-wrap items-center justify-between gap-x-3">
          <span className="flex items-center gap-1.5">
            <h2 className={cn("text-[1.0625rem] font-[680] tracking-[-0.015em]", !reached && "text-muted-foreground")}>{title}</h2>
            {info}
          </span>
          {aside && <span className="text-sm text-muted-foreground">{aside}</span>}
        </div>
        {children}
      </div>
    </li>
  )
}
