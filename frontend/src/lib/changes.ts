import { CircleCheckIcon, CircleXIcon, FilePlus2Icon, FileXIcon, PenLineIcon, type LucideIcon } from "lucide-react"

import type { Schemas } from "@/api/client"
import { longDay } from "@/lib/labels"

export type Change = Schemas["PublicChange"]

/**
 * What happened to a source or a promise, and the note its sign is on. A new one is not called evidence, nor
 * green: a promise may have sources and still none that shows it was kept.
 */
export const CHANGES: Record<Change["kind"], { label: string; icon: LucideIcon; color: string }> = {
  evidence_added: { label: "New source", icon: FilePlus2Icon, color: "var(--sky-5)" },
  relationship_changed: { label: "Corrected", icon: PenLineIcon, color: "var(--amber-5)" },
  evidence_withdrawn: { label: "Taken back", icon: FileXIcon, color: "var(--orange-5)" },
  marked_done: { label: "Marked done", icon: CircleCheckIcon, color: "var(--jade-5)" },
  done_withdrawn: { label: "No longer marked done", icon: CircleXIcon, color: "var(--orange-5)" },
}

/** The changes under the day they happened on where they are read, in the order they came. */
export function byDay(changes: Change[]): [day: string, changes: Change[]][] {
  const days = new Map<string, Change[]>()
  for (const change of changes) {
    const day = longDay(change.happened_at)
    days.set(day, [...(days.get(day) ?? []), change])
  }
  return [...days]
}
