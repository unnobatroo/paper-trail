import type { ReactNode } from "react"
import { Loader2Icon, SlidersHorizontalIcon, UploadIcon } from "lucide-react"

import { HelpMenu, type HelpActions } from "@/components/shell/help-menu"
import { SiteHeader } from "@/components/site/site-header"
import { Button } from "@/components/ui/button"
import { useCanChangePromises } from "@/lib/can-review"

type Props = HelpActions & {
  /** What running jobs are doing, shown while there are any. */
  progress: string | null
  ingesting: boolean
  /** What can't be changed here. */
  notice: ReactNode
  /** Which step of the review is open, and the way to the others. */
  steps: ReactNode
  onIngest: () => void
  onSettings: () => void
}

/** The top of the review: the site's own, with the review's tools and what it has to say. */
export function AppHeader({ progress, ingesting, notice, steps, onIngest, onSettings, ...help }: Props) {
  const canIngest = useCanChangePromises()
  return (
    <SiteHeader
      place="relative"
      view="review"
      steps={steps}
      notice={
        <>
          {progress && (
            <p role="status" className="flex items-center gap-2 text-sm text-info">
              <Loader2Icon className="size-4 shrink-0 animate-spin" aria-hidden="true" />
              {progress}
            </p>
          )}
          {notice}
        </>
      }
      tools={
        <>
          {canIngest && (
            <Button variant="ghost" title="Read a strategy" onClick={onIngest} disabled={ingesting}>
              <UploadIcon />
              <span className="max-xl:sr-only">{ingesting ? "Reading…" : "Ingest"}</span>
            </Button>
          )}
          <HelpMenu {...help} />
          <Button variant="ghost" size="icon" title="Settings" aria-label="Settings" onClick={onSettings}><SlidersHorizontalIcon /></Button>
        </>
      }
    />
  )
}
