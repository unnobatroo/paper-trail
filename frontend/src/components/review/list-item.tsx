import type { ReactNode } from "react"

import { PagePeek } from "@/components/list/page-peek"
import type { MarkedPage } from "@/components/paper/paper"
import { useKeptInView } from "@/hooks/use-kept-in-view"

type Props = {
  title: ReactNode
  /** The one open on the desk beside the list. */
  open: boolean
  onOpen: () => void
  /** The page it stands on. */
  page?: MarkedPage
  /** What stands under it. */
  children?: ReactNode
}

/** One card of a list on the left of the review, like a promise in the public list. A click anywhere on it opens it on the desk. */
export function ListItem({ title, open, onOpen, page, children }: Props) {
  const item = useKeptInView<HTMLLIElement>(open)
  return (
    <li
      ref={item}
      data-cursor={open ? "" : undefined}
      className="group relative my-1.5 flex min-h-29 items-center gap-3.5 px-3.5 overflow-clip rounded-2xl bg-card py-3 shadow-card transition-shadow duration-180 not-data-cursor:hover:shadow-[0_0_0_1px_var(--sand-8),0_14px_28px_-14px_#00000045] data-cursor:bg-(--chosen) data-cursor:shadow-[0_0_0_1px_var(--sand-8),0_14px_28px_-14px_#00000045] forced-colors:data-cursor:outline-2"
    >
      {page && <div className="-my-3 grid w-14 shrink-0 self-stretch"><PagePeek page={page} className="w-14.5" /></div>}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <button
          type="button"
          onClick={onOpen}
          aria-current={open ? "true" : undefined}
          className="line-clamp-2 text-left leading-tight font-semibold tracking-[-0.02em] outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
        >
          {title}
        </button>
        {children}
      </div>
    </li>
  )
}
