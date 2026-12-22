import type { ReactNode } from "react"
import { ChevronDownIcon } from "lucide-react"

/** Something of less weight, folded away behind a line that says what it is. */
export function Fold({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group/fold">
      <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-sm font-[580] text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
        <ChevronDownIcon className="size-4 shrink-0 group-open/fold:rotate-180" aria-hidden="true" />
        {summary}
      </summary>
      <div className="flex flex-col gap-2 pt-2">{children}</div>
    </details>
  )
}
