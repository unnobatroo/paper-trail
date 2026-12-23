import type { ReactNode } from "react"

import { Mascot } from "@/components/site/mascot"

type Props = { title: string; as?: "h1" | "h2"; children: ReactNode }

/** Says that there is nothing here, and what to do about it. */
export function Notice({ title, as: Heading = "h2", children }: Props) {
  return (
    <div className="grid justify-items-center gap-2 px-4 py-15 text-center">
      <Mascot size={120} lost />
      <Heading tabIndex={-1} className="mt-4.5 text-[2.125rem] leading-tight font-[660] tracking-[-0.045em] outline-none">{title}</Heading>
      <div className="grid justify-items-center gap-5 text-pretty text-muted-foreground">{children}</div>
    </div>
  )
}
