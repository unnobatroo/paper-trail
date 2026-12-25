import { ArrowUpRightIcon, GlobeIcon } from "lucide-react"

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { pathOf, siteOf } from "@/lib/trail"

/** The link a reader sent. Nobody has checked it: whose site it leads to is said first, and the whole address is there for who points at it. */
export function ReaderLink({ url }: { url: string }) {
  const path = pathOf(url)
  return (
    <Tooltip>
      <TooltipTrigger
        render={<a href={url} target="_blank" rel="noreferrer nofollow" />}
        className="group/link flex w-full shrink-0 items-center gap-3 rounded-xl border-[1.5px] border-foreground/85 bg-card py-2.5 pr-3.5 pl-3 text-left hover:bg-soft"
      >
        <span className="light grid size-9.5 shrink-0 place-items-center rounded-lg bg-mark text-ink"><GlobeIcon className="size-5" aria-hidden="true" /></span>
        <span className="grid min-w-0 flex-1">
          <span className="truncate text-[1.0625rem] leading-snug font-[640] tracking-[-0.02em]">{siteOf(url)}</span>
          {/* a finger can't point at it: there the whole path is in sight */}
          {path && <bdi className="truncate text-sm text-muted-foreground pointer-coarse:whitespace-normal pointer-coarse:wrap-anywhere">{path}</bdi>}
        </span>
        <ArrowUpRightIcon className="size-4.5 shrink-0 transition-transform duration-180 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </TooltipTrigger>
      <TooltipContent className="wrap-anywhere">{url}</TooltipContent>
    </Tooltip>
  )
}
