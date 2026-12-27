import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

type Props = {
  "aria-label": string
  /** The question, over the answers. */
  question?: ReactNode
  /** The answers to pick from, beside the buttons. */
  children?: ReactNode
  buttons: ReactNode
}

/** What to do about the thing on the desk, always in the same place under it. */
export function ActionCard({ question, children, buttons, ...props }: Props) {
  return (
    <section
      className={cn(
        "relative z-3 grid shrink-0 gap-2.5 compact:sticky compact:bottom-0 compact:-mx-2 compact:bg-background compact:px-3.5 compact:pt-3 compact:pb-[calc(0.875rem+env(safe-area-inset-bottom))] compact:shadow-[0_-14px_24px_-16px_#0006]",
        // one above the other in a low window, the answers would cover what they are about: there they come after it
        children && "low:@max-[44rem]:static! low:@max-[44rem]:shadow-none!",
      )}
      {...props}
    >
      {children ? (
        // the buttons stand beside the question too, so that they are as high as it and the answers
        <div className="grid grid-cols-[minmax(0,1fr)_10.5rem] gap-4 @max-5xl:grid-cols-[minmax(0,1fr)_auto] @max-[44rem]:grid-cols-[minmax(0,1fr)] @max-[44rem]:gap-2.5">
          <div className="grid gap-2.5">
            <div className="flex min-h-6 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">{question}</div>
            {children}
          </div>
          <div className="grid content-stretch gap-2.5 *:h-auto *:min-h-11 @max-[44rem]:grid-cols-2">{buttons}</div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 text-sm text-muted-foreground"><span className="flex flex-wrap gap-2.5 empty:hidden">{buttons}</span>{question}</div>
      )}
    </section>
  )
}

/** The key that does what the button does. */
export function Key({ children }: { children: string }) {
  return <kbd aria-hidden="true" className="rounded-md bg-current/12 px-1.75 py-0.5 font-sans text-xs leading-none font-semibold pointer-coarse:hidden"><span className="opacity-90">{children}</span></kbd>
}
