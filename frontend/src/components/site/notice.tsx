import type { ReactNode } from "react"

import { Mascot } from "@/components/site/mascot"
import { Thing } from "@/components/site/thing"
import type { ThingName } from "@/lib/things"

type Props = {
  title: string
  /** A thing from the desk that lies beside the character. */
  thing: ThingName
  /** Something was looked for and isn't there. */
  lost?: boolean
  children: ReactNode
}

/** Says that a list is empty, and what to do about it. */
export function Notice({ title, thing, lost = false, children }: Props) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-4 text-center">
      <div className="relative">
        <Thing name={thing} className="absolute top-8.5 left-1/2 z-1 translate-x-14 -rotate-10 drop-shadow-lying narrow:translate-x-11" />
        <Mascot size={120} mood={lost ? "lost" : "calm"} />
      </div>
      <h2 className="mt-4.5 text-[2.125rem] leading-tight font-[660] tracking-[-0.045em]">{title}</h2>
      <div className="grid justify-items-center gap-6 text-pretty text-muted-foreground">{children}</div>
    </div>
  )
}
