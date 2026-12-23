import type { ReactNode } from "react"
import { LockIcon } from "lucide-react"

import { InfoTip } from "@/components/tips"
import { useCanReview } from "@/lib/can-review"

type Props = {
  "aria-label": string
  /** The question, over the answers. */
  question?: ReactNode
  /** The answers to pick from, beside the buttons. */
  children?: ReactNode
  buttons: ReactNode
  /** At the end of the line: how far the reviewer has come. */
  aside?: ReactNode
}

/** What to do about the thing on the desk, always in the same place under it. */
export function ActionCard({ question, children, buttons, aside, ...props }: Props) {
  const canReview = useCanReview()
  const notes = (
    <>
      {question}
      {!canReview && (
        <p role="note" className="flex items-center gap-1.5 text-info">
          <LockIcon className="size-4 shrink-0" aria-hidden="true" />
          Read-only
          <InfoTip about="Read-only">You can browse everything. Deciding needs the review key, which you add in Settings.</InfoTip>
        </p>
      )}
      {aside && <p className="ml-auto tabular-nums">{aside}</p>}
    </>
  )
  return (
    <section
      className="relative z-3 grid shrink-0 gap-2.5 compact:sticky compact:bottom-0 compact:-mx-2 compact:bg-background compact:px-3.5 compact:pt-3 compact:pb-[calc(0.875rem+env(safe-area-inset-bottom))] compact:shadow-[0_-14px_24px_-16px_#0006]"
      {...props}
    >
      {children ? (
        <>
          <div className="flex min-h-6 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">{notes}</div>
          <div className="grid grid-cols-[minmax(0,1fr)_10.5rem] items-stretch gap-4 @max-[44rem]:grid-cols-[minmax(0,1fr)] @max-[44rem]:gap-2.5">
            {children}
            <div className="grid content-stretch gap-2.5 *:h-auto *:min-h-11 @max-[44rem]:grid-cols-2">{buttons}</div>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 text-sm text-muted-foreground"><span className="flex flex-wrap gap-2.5">{buttons}</span>{notes}</div>
      )}
    </section>
  )
}

/** The key that does what the button does. */
export function Key({ children }: { children: string }) {
  return <kbd aria-hidden="true" className="rounded-md bg-current/12 px-1.75 py-0.5 font-sans text-xs leading-none font-[600] pointer-coarse:hidden"><span className="opacity-90">{children}</span></kbd>
}
