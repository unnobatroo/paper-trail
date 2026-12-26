import type { ReactNode } from "react"
import { Loader2Icon, SlidersHorizontalIcon, UploadIcon } from "lucide-react"
import { Link } from "react-router"

import { HelpMenu, type HelpActions } from "@/components/shell/help-menu"
import { Logo } from "@/components/shell/logo"
import { Button } from "@/components/ui/button"
import { PROMISES, REVIEW } from "@/lib/address"
import { useCanChangePromises } from "@/lib/can-review"

const LINK = "inline-flex min-h-11 items-center text-muted-foreground hover:text-foreground aria-[current=page]:text-foreground"

type Props = HelpActions & {
  /** What running jobs are doing, shown while there are any. */
  progress: string | null
  ingesting: boolean
  /** What can't be changed here. */
  notice: ReactNode
  onIngest: () => void
  onSettings: () => void
}

/** The top of the review: the name, the way to the public pages and the tools. On a small screen it takes two lines. */
export function AppHeader({ progress, ingesting, notice, onIngest, onSettings, ...help }: Props) {
  const canIngest = useCanChangePromises()
  return (
    <header className="relative z-20 flex min-h-15 items-center gap-x-5 gap-y-2 px-3 narrow:flex-wrap max-sm:gap-x-2 max-sm:px-0 max-sm:pt-2 print:hidden">
      <Logo />
      <nav aria-label="Pages" data-tour="views" className="flex items-center gap-5 rounded-lg max-sm:order-2">
        <Link to={PROMISES} className={LINK}>All promises</Link>
        <Link to={REVIEW} aria-current="page" className={LINK}>Review</Link>
      </nav>
      {progress && (
        <p role="status" className="flex items-center gap-2 text-sm text-info max-sm:order-4 max-sm:basis-full">
          <Loader2Icon className="size-4 shrink-0 animate-spin" aria-hidden="true" />
          {progress}
        </p>
      )}
      <div className="ml-auto narrow:order-5 narrow:ml-0 narrow:basis-full narrow:empty:hidden">{notice}</div>
      <div className="flex shrink-0 items-center gap-0.5 narrow:ml-auto max-sm:order-1 max-sm:ml-0">
        {canIngest && (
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
