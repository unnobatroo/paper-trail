import { useEffect, useRef, type ReactNode } from "react"

import { PagePeek } from "@/components/list/page-peek"
import type { MarkedPage } from "@/components/paper/paper"
import { cn } from "@/lib/utils"

type Props = {
  title: ReactNode
  /** The one open on the desk beside the list. */
  open: boolean
  onOpen: () => void
  /** The page it stands on: the entry is then a card, like a promise in the public list. */
  page?: MarkedPage
  /** What stands before the title: the box to tick. */
  before?: ReactNode
  /** What stands under it. */
  children?: ReactNode
}

/** One entry of a list on the left of the review. A click anywhere on it opens it on the desk. */
export function ListItem({ title, open, onOpen, page, before, children }: Props) {
  const item = useRef<HTMLLIElement>(null)
  // moving with the keyboard must never leave the open entry out of sight
  useEffect(() => {
    if (open) item.current?.scrollIntoView?.({ block: "nearest" })
  }, [open])
  return (
    <li
      ref={item}
      data-cursor={open ? "" : undefined}
      className={cn(
        "group relative flex gap-2.5 px-3.5",
        page
          ? "my-1.5 min-h-29 items-center gap-3.5 overflow-clip rounded-2xl bg-card py-3 shadow-card transition-shadow duration-180 hover:shadow-[0_0_0_1.5px_var(--foreground),0_14px_28px_-14px_#00000045] data-cursor:shadow-[0_0_0_1.5px_var(--foreground),0_14px_28px_-14px_#00000045]"
          : "rounded-xl py-2.75 hover:bg-soft data-cursor:bg-card data-cursor:shadow-paper",
      )}
    >
      {before}
      {page && <div className="-my-3 grid w-14 shrink-0 self-stretch"><PagePeek page={page} className="w-14.5" /></div>}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <button
          type="button"
          onClick={onOpen}
          aria-current={open ? "true" : undefined}
          className="line-clamp-2 text-left leading-tight font-[620] tracking-[-0.02em] outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
        >
          {title}
        </button>
        {children}
      </div>
    </li>
  )
}
