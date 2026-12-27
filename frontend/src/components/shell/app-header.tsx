import type { ReactNode } from "react"
import { UploadIcon } from "lucide-react"

import { AboutTool, ReviewTools, type HelpActions } from "@/components/shell/review-tools"
import { SiteHeader } from "@/components/site/site-header"
import { Button } from "@/components/ui/button"
import { useCanChangePromises } from "@/lib/can-review"

type Props = HelpActions & {
  ingesting: boolean
  /** Which step of the review is open, and the way to the others. */
  steps: ReactNode
  onIngest: () => void
}

/** The top of the review: the site's own, with the review's steps and tools. The rest of the site is one step back, at the list. What comes and goes with a step stands in the footer: here nothing moves. */
export function AppHeader({ ingesting, steps, onIngest, ...help }: Props) {
  const canIngest = useCanChangePromises()
  return (
    <SiteHeader
      place="sticky"
      view="review"
      about={<AboutTool card={help.card} onCard={help.onCard} />}
      steps={steps}
      tools={
        <>
          {canIngest && (
            <Button variant="ghost" title="Read a strategy" data-ingest="" onClick={onIngest} disabled={ingesting}>
              <UploadIcon />
              <span className="max-xl:sr-only">{ingesting ? "Reading…" : "Ingest"}</span>
            </Button>
          )}
          <ReviewTools {...help} />
        </>
      }
    />
  )
}
