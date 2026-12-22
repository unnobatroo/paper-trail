import type { ReactNode } from "react"
import { LayoutGridIcon, Loader2Icon, ScaleIcon, SlidersHorizontalIcon, UploadIcon } from "lucide-react"

import { HelpMenu, type HelpActions } from "@/components/shell/help-menu"
import { Logo } from "@/components/shell/logo"
import { ViewLink } from "@/components/shell/view-link"
import { Button } from "@/components/ui/button"
import type { View } from "@/lib/address"
import { useCanReview } from "@/lib/can-review"

type Props = HelpActions & {
  view: View
  onView: (view: Exclude<View, "commitment">) => void
  /** The search of the page below, when it has one. */
  search?: ReactNode
  /** What running jobs are doing, shown while there are any. */
  progress: string | null
  ingesting: boolean
  onIngest: () => void
  onSettings: () => void
}

/** The top of every page: the name, the two pages, the search, and the tools. On a small screen it takes two lines. */
export function AppHeader({ view, onView, search, progress, ingesting, onIngest, onSettings, ...help }: Props) {
  const canReview = useCanReview()
  return (
    <header className="layer-header relative z-20 flex items-center gap-x-4 gap-y-2 py-2 pr-2.5 pl-4.5 max-sm:flex-wrap max-sm:gap-x-2 max-sm:pl-3 print:hidden">
      <Logo />
      <nav aria-label="Pages" data-tour="views" className="flex items-center gap-1 rounded-lg max-sm:order-2">
        <ViewLink view="overview" current={view} icon={LayoutGridIcon} onView={onView}>Promises</ViewLink>
        <ViewLink view="review" current={view} icon={ScaleIcon} onView={onView}>Review</ViewLink>
      </nav>
      {search}
      {progress && (
        <p role="status" className="flex items-center gap-2 text-sm text-info max-sm:order-4 max-sm:basis-full">
          <Loader2Icon className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
          {progress}
        </p>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-0.5 max-sm:order-1 max-sm:ml-0">
        {canReview && (
          <Button variant="ghost" title="Read a strategy" onClick={onIngest} disabled={ingesting}>
            <UploadIcon />
            {ingesting ? "Reading…" : "Ingest"}
          </Button>
        )}
        <HelpMenu {...help} />
        <Button variant="ghost" size="icon" title="Settings" aria-label="Settings" onClick={onSettings}><SlidersHorizontalIcon /></Button>
      </div>
    </header>
  )
}
