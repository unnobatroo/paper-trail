import { useEffect, useRef, type ReactNode } from "react"

type Props = {
  title: ReactNode
  /** The one open on the desk beside the list. */
  open: boolean
  onOpen: () => void
  /** What stands before the title: the box to tick. */
  before?: ReactNode
  /** What stands under it. */
  children?: ReactNode
}

/** One entry of a list on the left of the review. A click anywhere on it opens it on the desk. */
export function ListItem({ title, open, onOpen, before, children }: Props) {
  const item = useRef<HTMLLIElement>(null)
  // moving with the keyboard must never leave the open entry out of sight
  useEffect(() => {
    if (open) item.current?.scrollIntoView?.({ block: "nearest" })
  }, [open])
  return (
    <li
      ref={item}
      data-cursor={open ? "" : undefined}
      className="relative flex gap-2.5 rounded-lg p-2.5 hover:bg-soft data-cursor:bg-soft data-cursor:shadow-[inset_0_0_0_1.5px_var(--primary)]"
    >
      {before}
      <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
        <button
          type="button"
          onClick={onOpen}
          aria-current={open ? "true" : undefined}
          className="line-clamp-2 text-left leading-[1.35] font-semibold outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-primary"
        >
          {title}
        </button>
        {children}
      </div>
    </li>
  )
}
