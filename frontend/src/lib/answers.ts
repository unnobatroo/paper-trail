import { CornerDownRightIcon, FileCheck2Icon, HandCoinsIcon, LayersIcon, Link2OffIcon, type LucideIcon } from "lucide-react"

import type { Relationship } from "@/lib/labels"

type Answer = {
  label: string
  help: string
  icon: LucideIcon
  /** The paper it is written on: a light scale, so what it colours carries .light. */
  color: string
}

/** What a person can say about a source, as the notes on the review's desk say it. */
export const ANSWERS: Record<Relationship, Answer> = {
  direct_implementation: { label: "Direct evidence", help: "Work on this", icon: FileCheck2Icon, color: "var(--jade-5)" },
  supporting: { label: "Supporting", help: "Context, not proof", icon: LayersIcon, color: "var(--sky-5)" },
  budget: { label: "Budget", help: "Money for it", icon: HandCoinsIcon, color: "var(--amber-5)" },
  related_but_indirect: { label: "Indirect", help: "Related, not this", icon: CornerDownRightIcon, color: "var(--orange-5)" },
  probably_unrelated: { label: "Unrelated", help: "Something else", icon: Link2OffIcon, color: "var(--sand-5)" },
}
