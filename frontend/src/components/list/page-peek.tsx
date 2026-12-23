import type { Ref } from "react"

import { Paper, type MarkedPage } from "@/components/paper/paper"
import { cn } from "@/lib/utils"

type Props = { page: MarkedPage & { id?: number }; ref?: Ref<HTMLSpanElement>; className?: string }

/** A promise's page peeking out of its row, and rising a little when the row is pointed at. */
export function PagePeek({ page, ref, className }: Props) {
  return (
    <span aria-hidden="true" className="relative self-stretch">
      <span ref={ref} data-home={page.id} data-tilt="-3" className={cn("light absolute top-4.5 w-21 -rotate-3 paper page-shape transition-[translate,rotate] duration-220 ease-settle group-hover:-translate-y-2.5 group-hover:rotate-1", className)}>
        <Paper promise={page} />
      </span>
    </span>
  )
}
