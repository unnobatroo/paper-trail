import type { ReactNode } from "react"

import { Glass } from "@/components/glass"

/** Which page of the strategy it is, in the corner of its picture. */
export const PageNumber = ({ children }: { children: ReactNode }) => (
  <span className="absolute bottom-3.5 left-3.5 isolate z-2 rounded-full px-3.5 py-1.5 text-xs font-semibold">
    <Glass radius={16} />
    {children}
  </span>
)
