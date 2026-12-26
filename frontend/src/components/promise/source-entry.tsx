import type { ReactNode } from "react"

import type { Schemas } from "@/api/client"
import { OwnReport } from "@/components/evidence-bits"
import { ANSWERS } from "@/lib/answers"
import { longDay, type Relationship } from "@/lib/labels"
import { cn } from "@/lib/utils"

/** The light grey of what is chosen comes up under it, wider than its words, between the lines. */
const PRESSABLE = "isolate cursor-pointer before:absolute before:-inset-x-3.5 before:inset-y-1 before:-z-1 before:rounded-2xl before:transition-colors before:duration-150 hover:before:bg-(--chosen) has-[h3_button:focus-visible]:before:bg-(--chosen) has-[h3_button:focus-visible]:before:outline-3 has-[h3_button:focus-visible]:before:outline-ring"

type Props = {
  ev: Schemas["EvidenceItem"]
  /** What a person said it shows; one the API hasn't sent counts as supporting. */
  relationship: Relationship | undefined
  /** Where all of it can be pressed. What is pressed for the keyboard is the button in its title. */
  onPress?: () => void
  /** Where it comes from, in its last line. */
  from: ReactNode
  children: ReactNode
}

/** A source on record, wherever it is shown: an entry under a thin line, on the sheet it is listed on. Its answer has the colour it has in the review, and says itself in words. */
export function SourceEntry({ ev, relationship = "supporting", onPress, from, children }: Props) {
  const { label, icon: Icon, ink } = ANSWERS[relationship]
  return (
    <article
      onClick={onPress && ((e) => {
        const at = e.target as Element
        // not for what is on it, what opened from it, or words being copied
        if (!e.currentTarget.contains(at) || at.closest("a, button") || getSelection()?.toString()) return
        onPress()
      })}
      className={cn("relative grid shrink-0 justify-items-start gap-1.5 border-t pt-3.5 pb-2.5", onPress && PRESSABLE)}
    >
      <p className="mb-0.5 flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-sm text-foreground/75">
        <span className="flex items-center gap-1.5">
          <Icon className="size-4.25" strokeWidth={2.2} style={{ color: ink }} aria-hidden="true" />
          {label}
        </span>
        {ev.published_on && <time dateTime={ev.published_on}>{longDay(ev.published_on)}</time>}
      </p>
      {children}
      <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-foreground/75">
        {from}
        {ev.progress_report && <OwnReport />}
      </div>
    </article>
  )
}
