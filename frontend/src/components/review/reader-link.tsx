import { ExternalLinkIcon } from "lucide-react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { pathOf, siteOf } from "@/lib/trail"

/** The link a reader sent, on one line. Nobody has checked it: whose site it leads to always stays in sight, and the whole address is there for who points at it. */
export function ReaderLink({ url }: { url: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={<a href={url} target="_blank" rel="noreferrer nofollow" />}
        className="group/link flex max-w-full shrink-0 items-center gap-1.75 self-start rounded-sm px-1 text-left pointer-coarse:min-h-11"
      >
        <ExternalLinkIcon className="size-4 shrink-0" aria-hidden="true" />
        {/* two boxes that read as one address: only the path is ever cut */}
        <span className="flex min-w-0 *:underline *:decoration-foreground/30 *:underline-offset-4 group-hover/link:*:decoration-foreground">
          <span className="min-w-0 wrap-anywhere font-[570]">{siteOf(url)}</span>
          <bdi className="min-w-0 shrink-9999 truncate text-muted-foreground">{pathOf(url)}</bdi>
        </span>
        <span className="sr-only"> (opens in a new tab)</span>
      </TooltipTrigger>
      <TooltipContent className="wrap-anywhere">{url}</TooltipContent>
    </Tooltip>
  )
}
