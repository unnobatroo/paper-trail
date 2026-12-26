import { ArrowUpRightIcon } from "lucide-react"

import { siteOf } from "@/lib/trail"

/** The way to a source, by the name of its site. Its full name is the source's title. */
export function SourceLink({ url, title }: { url: string; title?: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center gap-1 rounded-sm text-sm underline-offset-3 hover:underline pointer-coarse:min-h-11">
      {siteOf(url)}
      <ArrowUpRightIcon className="size-3.75 shrink-0" aria-hidden="true" />
      <span className="sr-only">{title && `: ${title}`} (opens in a new tab)</span>
    </a>
  )
}
