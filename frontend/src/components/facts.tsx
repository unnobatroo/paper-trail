import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

/** A list of facts, two beside each other where there is room. */
export function Facts({ children }: { children: ReactNode }) {
  return <div className="@container"><dl className="grid gap-3 @sm:grid-cols-2">{children}</dl></div>
}

/** One fact: its icon, what it is about, and what is known. */
export function Fact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[1.375rem_minmax(0,1fr)] gap-x-2.5">
      <dt className="contents text-sm leading-tight text-muted-foreground">
        <Icon className="mt-0.5 size-4.5" aria-hidden="true" />
        <span>{label}</span>
      </dt>
      <dd className="col-start-2 font-semibold">{children}</dd>
    </div>
  )
}
