import { ArchiveIcon } from "lucide-react"

import type { Schemas } from "@/api/client"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { longDay } from "@/lib/labels"

/** The way to the page as an archive kept it. */
export function SavedCopy({ copy }: { copy: Schemas["SourceCopy"] }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<a href={copy.url} target="_blank" rel="noreferrer" />}
        className="inline-flex items-center gap-1 underline decoration-current/30 underline-offset-3 hover:text-foreground pointer-coarse:min-h-11"
      >
        <ArchiveIcon className="size-3.75" aria-hidden="true" />
        Saved copy, {longDay(copy.captured_at)}
        <span className="sr-only">. Kept by the Wayback Machine in case the council removes the page (opens in a new tab)</span>
      </TooltipTrigger>
      <TooltipContent>Kept by the Wayback Machine in case the council removes the page</TooltipContent>
    </Tooltip>
  )
}
