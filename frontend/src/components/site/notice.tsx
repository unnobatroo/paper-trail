import type { ReactNode } from "react"

import { Mascot } from "@/components/site/mascot"

type Props = {
  title: string
  /** A thing from the desk that lies beside the character. */
  picture: string
  /** Something was looked for and isn't there. */
  lost?: boolean
  children: ReactNode
}

/** Says that a list is empty, and what to do about it. */
export function Notice({ title, picture, lost = false, children }: Props) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-15 text-center">
      <div className="relative">
        <img src={picture} alt="" className="absolute top-8.5 left-1/2 z-1 w-26 translate-x-17 -rotate-10 drop-shadow-[0_12px_10px_#0004] narrow:w-21 narrow:translate-x-13.5" />
        <Mascot size={120} mood={lost ? "lost" : "calm"} />
      </div>
      <h2 className="mt-4.5 text-[2.125rem] leading-tight font-[660] tracking-[-0.045em]">{title}</h2>
      <div className="grid justify-items-center gap-6 text-pretty text-muted-foreground">{children}</div>
    </div>
  )
}
