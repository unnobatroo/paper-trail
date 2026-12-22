import type { ReactNode } from "react"

/**
 * The desk: what is being checked on the left, what it is checked against on the right, and what
 * to do about it under both, always in reach. Side by side each half scrolls on its own; where the
 * desk is narrow they stand one above the other and scroll together. On a small screen it all
 * scrolls as one.
 */
export function Desk({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="@container flex h-full flex-col gap-3 compact:overflow-y-auto">
      <div
        data-slot="desk-pair"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-2xl *:shrink-0 @min-[44rem]:grid @min-[44rem]:grid-cols-2 @min-[44rem]:overflow-visible @min-[44rem]:*:min-h-0 @min-[44rem]:*:overflow-y-auto compact:flex-none compact:overflow-visible"
      >
        {children}
      </div>
      {action}
    </div>
  )
}
