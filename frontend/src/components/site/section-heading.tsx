import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

type Props = { id: string; title: ReactNode; className?: string; children?: ReactNode }

/** What a part of a page is called, and a line about it. */
export function SectionHeading({ id, title, className, children }: Props) {
  return (
    <div className={cn("mx-auto mb-10 max-w-[34em] text-center narrow:mb-7", className)}>
      <h2 id={id} className="section-title">{title}</h2>
      {children && <p className="mt-3 text-xl leading-normal text-balance text-foreground/80">{children}</p>}
    </div>
  )
}
