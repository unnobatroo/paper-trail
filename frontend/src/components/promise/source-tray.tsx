import { useId, type ReactNode } from "react"
import { CircleCheckIcon } from "lucide-react"

import { cn } from "@/lib/utils"

type Props = {
  /** Said where it isn't clear from what stands above it. */
  title?: string
  className?: string
  children: ReactNode
}

/** The sources on record, always in a tray of their own: what is on the site already looks the same everywhere, and like nothing else. */
export function SourceTray({ title, className, children }: Props) {
  const id = useId()
  return (
    <section aria-labelledby={title && id} className={cn("grid shrink-0 gap-2.5 rounded-2xl bg-soft p-3 print:border print:p-2", className)}>
      {title && (
        <h3 id={id} className="flex items-center gap-1.75 px-1 pt-0.5 text-sm font-[620]">
          <CircleCheckIcon className="size-4 shrink-0 text-success" strokeWidth={2.2} aria-hidden="true" />
          {title}
        </h3>
      )}
      {children}
    </section>
  )
}
