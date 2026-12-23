import { ANSWERS } from "@/lib/answers"
import type { Relationship } from "@/lib/labels"

/** What is stamped on the source, or the promise, a person has just decided about. */
export type VerdictStamp = { label: string; color: string }

export const REJECTED: VerdictStamp = { label: "Rejected", color: "var(--ruby-5)" }
export const CONFIRMED: VerdictStamp = { label: "Confirmed", color: "var(--jade-5)" }
export const answered = (relationship: Relationship): VerdictStamp => ANSWERS[relationship]

/** The stamp stays this long before what it is on slides away. In seconds. */
export const STAMP_STAYS = 0.72
export const SLIDES_AWAY = 0.3
