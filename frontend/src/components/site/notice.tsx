import type { ReactNode } from "react"

import { Mascot } from "@/components/site/mascot"
import { Thing } from "@/components/site/thing"
import type { ThingName } from "@/lib/things"
import { cn } from "@/lib/utils"

type Props = {
  title: string
  /** A thing from the desk that lies beside the character. */
  thing: ThingName
  /** Something was looked for and isn't there. */
  lost?: boolean
  /** The words stand beside the character where there is room, so that the page stays low; in a wide window they start beside the line above. */
  beside?: boolean
  children: ReactNode
}

/** Says that a list is empty, and what to do about it. */
export function Notice({ title, thing, lost = false, beside = false, children }: Props) {
  return (
    <div className={cn("grid justify-items-center gap-2 px-4 py-4 text-center", beside && "md:mx-auto md:w-fit md:grid-cols-[auto_auto] md:items-center md:gap-x-36 md:text-left lg:-mt-7 lg:py-0")}>
      <div className="relative">
        <Thing name={thing} className="absolute bottom-0 left-1/2 z-1 translate-x-14 -rotate-10 drop-shadow-lying narrow:translate-x-11" />
        <Mascot size={120} mood={lost ? "lost" : "calm"} />
      </div>
      <div className={cn("grid justify-items-center gap-2", beside && "md:justify-items-start")}>
        <h2 className={cn("mt-4.5 text-[2.125rem] leading-tight font-[660] tracking-[-0.045em]", beside && "md:mt-0")}>{title}</h2>
        <div className={cn("grid justify-items-center gap-6 text-pretty text-muted-foreground", beside && "md:max-w-[24em] md:justify-items-start md:gap-4")}>{children}</div>
      </div>
    </div>
  )
}
