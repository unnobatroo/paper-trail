import type { ReactNode } from "react"

import { Mascot } from "@/components/site/mascot"
import { cn } from "@/lib/utils"

type Props = {
  title: string
  /** What the character makes of it: something was looked for and isn't there, or all the work is done. Without it there are only words. */
  mood?: "lost" | "glad"
  /** The words stand beside the character where there is room, so that the page stays low. */
  beside?: boolean
  className?: string
  children?: ReactNode
}

/** Says that a list is empty, and what to do about it. */
export function Notice({ title, mood, beside = false, className, children }: Props) {
  return (
    <div className={cn("grid justify-items-center gap-2 px-4 py-4 text-center", beside && "md:mx-auto md:w-fit md:grid-cols-[auto_auto] md:items-center md:gap-x-12 md:text-left lg:py-0", className)}>
      {mood && <Mascot size={120} mood={mood} />}
      <div className={cn("grid justify-items-center gap-2", beside && "md:justify-items-start")}>
        <h2 className={cn("text-4xl leading-tight font-bold tracking-[-0.045em]", mood && "mt-4.5", beside && "md:mt-0")}>{title}</h2>
        {children && <div className={cn("grid justify-items-center gap-6 text-pretty text-muted-foreground", beside && "md:max-w-[24em] md:justify-items-start md:gap-4")}>{children}</div>}
      </div>
    </div>
  )
}
