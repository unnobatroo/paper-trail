import type { ReactNode } from "react"

import type { Schemas } from "@/api/client"
import { OwnReport } from "@/components/evidence-bits"
import { ANSWERS } from "@/lib/answers"
import { longDay, type Relationship } from "@/lib/labels"

type Props = {
  ev: Schemas["EvidenceItem"]
  /** What a person said it shows; one the API hasn't sent counts as supporting. */
  relationship: Relationship | undefined
  /** What can be done about it, in its corner. */
  action?: ReactNode
  /** Where it comes from, in its last line. */
  from: ReactNode
  children: ReactNode
}

/** A source on record, wherever it is shown: an entry under a thin line, on the sheet it is listed on. Its answer has the colour it has in the review, and says itself in words. */
export function SourceEntry({ ev, relationship = "supporting", action, from, children }: Props) {
  const { label, icon: Icon, ink } = ANSWERS[relationship]
  return (
    <article className="relative grid shrink-0 justify-items-start gap-1.5 border-t pt-3.5 pb-2.5">
      <p className="mb-0.5 flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-foreground/75">
        <span className="flex items-center gap-1.5">
          <Icon className="size-4.25" strokeWidth={2.2} style={{ color: ink }} aria-hidden="true" />
          {label}
        </span>
        <span className="flex items-center gap-1.5">
          {ev.published_on && <time dateTime={ev.published_on}>{longDay(ev.published_on)}</time>}
          {action}
        </span>
      </p>
      {children}
      <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground/75">
        {from}
        {ev.progress_report && <OwnReport />}
      </div>
    </article>
  )
}
