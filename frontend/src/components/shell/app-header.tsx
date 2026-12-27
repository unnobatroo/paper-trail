import type { ReactNode } from "react"
import { UploadIcon } from "lucide-react"

import { HelpMenu, type HelpActions } from "@/components/shell/help-menu"
import { Settings } from "@/components/shell/settings"
import { SiteHeader } from "@/components/site/site-header"
import { Button } from "@/components/ui/button"
import { useCanChangePromises } from "@/lib/can-review"

type Props = HelpActions & {
  ingesting: boolean
  /** Which step of the review is open, and the way to the others. */
  steps: ReactNode
  onIngest: () => void
}

/** The top of the review: the site's own, with the review's steps and tools. What comes and goes with a step stands in the footer: here nothing moves. */
export function AppHeader({ ingesting, steps, onIngest, ...help }: Props) {
  const canIngest = useCanChangePromises()
  return (
    <SiteHeader
      place="sticky"
      view="review"
      steps={steps}
      tools={
        <>
          {canIngest && (
            <Button variant="ghost" title="Read a strategy" data-ingest="" onClick={onIngest} disabled={ingesting}>
              <UploadIcon />
              <span className="max-xl:sr-only">{ingesting ? "Reading…" : "Ingest"}</span>
            </Button>
          )}
          <HelpMenu {...help} />
          <Settings />
        </>
      }
    />
  )
}
