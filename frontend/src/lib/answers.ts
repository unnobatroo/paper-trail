import { CornerDownRightIcon, FileCheck2Icon, HandCoinsIcon, LayersIcon, Link2OffIcon, type LucideIcon } from "lucide-react"

import type { Relationship } from "@/lib/labels"

type Answer = {
  label: string
  help: string
  icon: LucideIcon
  /** The paper it is written on: a light scale, so what it colours carries .light. */
  color: string
  /** The same colour to draw its icon with, on a card. */
  ink: string
}

/** What a person can say about a source, as the notes on the review's desk say it. */
export const ANSWERS: Record<Relationship, Answer> = {
  direct_implementation: { label: "Direct evidence", help: "It shows work on this promise", icon: FileCheck2Icon, color: "var(--jade-5)", ink: "var(--jade-11)" },
  supporting: { label: "Supporting", help: "It adds context, not proof", icon: LayersIcon, color: "var(--sky-5)", ink: "var(--sky-11)" },
  budget: { label: "Budget", help: "It shows money for it", icon: HandCoinsIcon, color: "var(--amber-5)", ink: "var(--amber-11)" },
  related_but_indirect: { label: "Indirect", help: "Related work, not this", icon: CornerDownRightIcon, color: "var(--orange-5)", ink: "var(--orange-11)" },
  probably_unrelated: { label: "Unrelated", help: "About something else", icon: Link2OffIcon, color: "var(--sand-5)", ink: "var(--sand-11)" },
}
