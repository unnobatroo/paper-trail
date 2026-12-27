import type { ReactNode } from "react"

/**
 * The desk: what is being checked on the left, what it is checked against on the right, and what
 * to do about it under both, always in reach. Where the desk is narrow the halves stand one above
 * the other and scroll together. On a small screen it all scrolls as one.
 */
export function Desk({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="@container flex h-full flex-col gap-5 compact:gap-4 compact:overflow-x-clip compact:overflow-y-auto compact:scroll-fade">
      <div
        data-slot="desk-pair"
        className="relative flex min-h-0 flex-1 flex-col -mx-1 gap-4 overflow-y-auto scrollbar-none p-1 *:shrink-0 @max-[44rem]:scroll-fade compact:mask-none @min-[44rem]:grid @min-[44rem]:grid-cols-2 @min-[44rem]:grid-rows-[minmax(0,1fr)] @min-[44rem]:gap-6.5 @min-[44rem]:overflow-visible compact:flex-none compact:overflow-visible"
      >
        {children}
      </div>
      {action}
    </div>
  )
}
