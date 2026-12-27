import type { ReactNode } from "react"

type Props = {
  title: ReactNode
  /** One short line under it. */
  text?: string
  /** What else belongs to the headline: a button, a picture. */
  children?: ReactNode
}

/** The headline of a page, in the same size and place on each: in the middle, under the menu bar. What follows it reads from the left. */
export const PageHeading = ({ title, text, children }: Props) => (
  <div className="grid justify-items-center gap-4.5 pt-27.5 pb-14 text-center narrow:pt-22 narrow:pb-9.5">
    <h1 tabIndex={-1} className="page-title">{title}</h1>
    {text && <p className="max-w-[32em] text-xl leading-normal text-balance text-foreground/80 narrow:text-lg">{text}</p>}
    {children}
  </div>
)
