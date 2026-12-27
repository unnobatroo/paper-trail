import { TriangleAlertIcon } from "lucide-react"

import { Stamp } from "@/components/site/stamp"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { CONTRACT_CHANGED, resultWording, type Result } from "@/lib/results"
import { cn } from "@/lib/utils"

const COLOR: Record<Exclude<Result, "done">, string> = {
  progress: "bg-(--jade-4) text-(--jade-12)",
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
  const says = (
    <>
      {resultWording(result).label}
      {/* the space lets it break here on a small phone */}
      {contractChanged && " "}
      {contractChanged && (
        <Tooltip>
          {/* no stop of its own for the keyboard: it stands in a link, whose name says it */}
          <TooltipTrigger render={<span />} className={cn("relative z-1 text-[0.92em] whitespace-nowrap", result !== "done" && "ml-0.75")}>
            <TriangleAlertIcon className={cn("inline size-[1.15em] align-[-0.18em]", result !== "done" && "text-warning")} aria-hidden="true" />
            {/* in short for everyone who sees it, in full for a pointer and a screen reader */}
            <span aria-hidden="true"> contract changed</span>
            <span className="sr-only">. {CONTRACT_CHANGED}</span>
          </TooltipTrigger>
          <TooltipContent>{CONTRACT_CHANGED}</TooltipContent>
        </Tooltip>
      )}
    </>
  )
  if (result === "done") return <Stamp small done className={cn("flex-wrap whitespace-nowrap", className)}>{says}</Stamp>
  return <span className={cn("rounded-2xl px-3 py-1.25 text-sm font-semibold whitespace-nowrap", COLOR[result], className)}>{says}</span>
}
