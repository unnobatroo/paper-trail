import type { ReactNode } from "react"

/**
 * The desk: what is being checked on the left, what it is checked against on the right, and what
 * to do about it under both, always in reach. Where the desk is narrow the halves stand one above
 * the other and scroll together, with the scroll bar beside them. On a small screen it all scrolls as one.
 */
export function Desk({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="@container flex h-full flex-col gap-5 compact:gap-4 compact:overflow-x-clip compact:overflow-y-auto">
      <div
        data-slot="desk-pair"
        className="relative flex min-h-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto -ml-1 -mr-4.5 p-1 pr-0 scrollbar-thin narrow:-mr-2.5 *:w-[100cqw] *:shrink-0 @min-[44rem]:-mr-1 @min-[44rem]:pr-1 @min-[44rem]:*:w-auto compact:mr-0 compact:*:w-auto @min-[44rem]:grid @min-[44rem]:grid-cols-2 @min-[44rem]:grid-rows-[minmax(0,1fr)] @min-[44rem]:gap-6.5 @min-[44rem]:overflow-visible compact:flex-none compact:overflow-visible"
      >
        {children}
      </div>
      {action}
    </div>
  )
}
