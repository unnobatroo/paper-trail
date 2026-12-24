import type { Ref } from "react"

import { Paper, type MarkedPage } from "@/components/paper/paper"
import { cn } from "@/lib/utils"

type Props = { page: MarkedPage & { id?: number }; ref?: Ref<HTMLSpanElement>; className?: string }

/** A promise's page peeking out of its row, and rising a little when the row is pointed at. */
export function PagePeek({ page, ref, className }: Props) {
  return (
    <span aria-hidden="true" className="relative self-stretch">
      <span ref={ref} data-home={page.id} className={cn("light absolute top-4.5 w-21 paper page-shape transition-[translate] duration-350 ease-settle group-hover:-translate-y-2.5", className)}>
        <Paper promise={page} />
      </span>
    </span>
  )
}
