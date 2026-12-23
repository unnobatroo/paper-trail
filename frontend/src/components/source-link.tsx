import { ExternalLinkIcon } from "lucide-react"

import { siteOf } from "@/lib/trail"

/** The way to a source, by the name of its site. Its full name is the source's title. */
export function SourceLink({ url, title }: { url: string; title?: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center gap-1.5 rounded-sm text-sm font-[580] underline underline-offset-3 hover:decoration-2 pointer-coarse:min-h-11">
      <ExternalLinkIcon className="size-4 shrink-0" aria-hidden="true" />
      {siteOf(url)}
      <span className="sr-only">{title && `: ${title}`} (opens in a new tab)</span>
    </a>
  )
}
