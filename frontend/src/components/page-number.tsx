import type { ReactNode } from "react"
import { Maximize2Icon } from "lucide-react"
import { useMediaQuery } from "@uidotdev/usehooks"

import { Glass } from "@/components/glass"

const PILL = "absolute bottom-3.5 left-3.5 isolate z-2 rounded-full px-3.5 py-1.5 text-xs font-semibold"

/** Which page of the strategy it is, in the corner of its picture. To a finger it opens the picture alone, to zoom in and read: a phone shows it too small. */
export function PageNumber({ image, children }: { image: string; children: ReactNode }) {
  const touch = useMediaQuery("(pointer: coarse)")
  if (!touch) return <span className={PILL}><Glass radius={16} />{children}</span>
  return (
    <a href={image} target="_blank" rel="noreferrer" className={`${PILL} flex items-center gap-1.75 after:absolute after:-inset-2`}>
      <Glass radius={16} />
      {children}
      <Maximize2Icon className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}
