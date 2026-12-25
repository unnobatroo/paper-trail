import type { CSSProperties, ReactNode } from "react"

import type { Schemas } from "@/api/client"
import { ANSWERS } from "@/lib/answers"
import { longDay, type Relationship } from "@/lib/labels"
import { cn } from "@/lib/utils"

type Props = {
  ev: Schemas["EvidenceItem"]
  /** What a person said it shows; one the API hasn't sent counts as supporting. */
  relationship: Relationship | undefined
  className?: string
  children: ReactNode
}

/** A source on record, wherever it is shown: a card with a breath of the colour its answer has in the review, and that answer on a slip. */
export function SourceCard({ ev, relationship = "supporting", className, children }: Props) {
  const { label, icon: Icon, color } = ANSWERS[relationship]
  const paper = { "--note": color } as CSSProperties
  return (
    <article style={paper} className={cn("relative grid shrink-0 justify-items-start gap-1.5 source-card px-4.5 pt-3.5 pb-4", className)}>
      <p className="mb-1 flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm">
        {/* set again: it is a light colour here, whatever the theme */}
        <span style={paper} className="light flex h-7 items-center gap-1.5 rounded-lg note-paper px-2 font-[640]">
          <Icon className="size-4" strokeWidth={2.2} aria-hidden="true" />
          {label}
        </span>
        {ev.published_on && <time dateTime={ev.published_on} className="font-[570] text-foreground/75">{longDay(ev.published_on)}</time>}
      </p>
      {children}
    </article>
  )
}
