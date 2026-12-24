import { TriangleAlertIcon } from "lucide-react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { CONTRACT_CHANGED, resultWording, type Result } from "@/lib/results"
import { cn } from "@/lib/utils"

const PROVEN = "bg-(--jade-4) text-(--jade-12)"
const COLOR: Record<Result, string> = {
  done: PROVEN,
  progress: PROVEN,
  reported: "bg-(--sky-4) text-(--sky-12)",
  review: "bg-(--amber-4) text-(--amber-12)",
  gap: "bg-soft text-muted-foreground",
  unsearched: "bg-soft text-muted-foreground",
}

type Props = {
  result: Result
  /** A contract behind it was later amended or cancelled. */
  contractChanged: boolean
  className?: string
}

export function ResultTag({ result, contractChanged, className }: Props) {
  return (
    <span className={cn("rounded-2xl px-3 py-1.25 text-sm font-[570] whitespace-nowrap", COLOR[result], className)}>
      {resultWording(result).label}
      {contractChanged && (
        <Tooltip>
          {/* no stop of its own for the keyboard: it stands in a link, whose name says it */}
          <TooltipTrigger render={<span />} className="relative z-1 ml-1.5 text-[0.92em] whitespace-nowrap">
            <TriangleAlertIcon className="inline size-[1.15em] align-[-0.18em] text-warning" aria-hidden="true" />
            {/* in short for everyone who sees it, in full for a pointer and a screen reader */}
            <span aria-hidden="true"> contract changed</span>
            <span className="sr-only">. {CONTRACT_CHANGED}</span>
          </TooltipTrigger>
          <TooltipContent>{CONTRACT_CHANGED}</TooltipContent>
        </Tooltip>
      )}
    </span>
  )
}
