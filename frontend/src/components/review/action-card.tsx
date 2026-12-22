import type { ReactNode } from "react"
import { LockIcon } from "lucide-react"

import { InfoTip } from "@/components/tips"
import { Card } from "@/components/ui/card"
import { useCanReview } from "@/lib/can-review"
import { cn } from "@/lib/utils"

type Props = {
  "aria-label": string
  /** Too much to keep in view on a small screen: there it comes at the end of the desk. */
  long?: boolean
  /** What is decided, above the buttons. */
  children?: ReactNode
  buttons: ReactNode
  /** At the end of the buttons' line: how far the reviewer has come. */
  aside?: ReactNode
}

/** What to do about the thing on the desk, always in the same place under it. */
export function ActionCard({ long = false, children, buttons, aside, ...props }: Props) {
  const canReview = useCanReview()
  return (
    <Card className={cn("shrink-0", !long && "compact:sticky compact:bottom-0 compact:z-10 compact:bg-popover")} {...props}>
      {children}
      <div className="flex flex-wrap items-center gap-2">
        {buttons}
        {!canReview && (
          <p role="note" className="flex items-center gap-1.5 text-sm text-info">
            <LockIcon className="size-4 shrink-0" aria-hidden="true" />
            Read-only
            <InfoTip about="Read-only">You can browse everything. Deciding needs the review key, which you add in Settings.</InfoTip>
          </p>
        )}
        {aside && <p className="ml-auto text-sm text-muted-foreground tabular-nums">{aside}</p>}
      </div>
    </Card>
  )
}

/** The key that does what the button does. */
export function Key({ children }: { children: string }) {
  return <kbd aria-hidden="true" className="rounded-[5px] bg-current/15 px-1.5 font-sans text-xs leading-4.5 font-semibold @max-[30rem]:hidden pointer-coarse:hidden"><span className="opacity-90">{children}</span></kbd>
}
