import { CircleCheckIcon, CircleDashedIcon, CircleIcon, EyeIcon, FlagIcon, type LucideIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"

/** What the record says about one promise. The API decides it; this is its wording. */
export type Result = NonNullable<WorkspaceRow["verdict"]>

type Wording = {
  key: Result
  icon: LucideIcon
  /** Wherever the result is named. */
  label: string
  /** How that was decided. */
  why: string
}

/** In the order the promises are listed: what is known first, then what is still open. */
export const RESULTS: Wording[] = [
  { key: "done", icon: CircleCheckIcon, label: "Evidence it’s done", why: "A person read the sources and decided it’s all done." },
  { key: "progress", icon: CircleCheckIcon, label: "Evidence found", why: "A person read the source and decided it shows work on this." },
  { key: "reported", icon: FlagIcon, label: "Council reports progress", why: "The council’s own report says so. We found no independent evidence yet." },
  { key: "review", icon: EyeIcon, label: "Being checked", why: "The search found possible sources. A person has to read them first." },
  { key: "gap", icon: CircleIcon, label: "No evidence found yet", why: "We confirmed nothing on official websites. The council may still have done it." },
  { key: "unsearched", icon: CircleDashedIcon, label: "Not looked up yet", why: "We haven’t searched for this one yet." },
]

/** Goes wherever a result is shown that rests on such a contract, a promise marked as done above all. */
export const CONTRACT_CHANGED = "A contract behind this was later amended or cancelled."

const BY_KEY = new Map(RESULTS.map((r) => [r.key, r]))
export const resultWording = (key: Result): Wording => BY_KEY.get(key)!

/** A result where only its icon shows, with the contract that changed behind it. */
export const resultInWords = (key: Result, contractChanged: boolean): string => `${resultWording(key).label}${contractChanged ? `. ${CONTRACT_CHANGED}` : ""}`

/** Whether a promise may show proof: only its result decides, never the sources beside it. */
export const isProven = (result: Result): boolean => result === "done" || result === "progress"

/** Whether it rests on sources a person confirmed, the council's own report among them. */
export const isChecked = (result: Result): boolean => isProven(result) || result === "reported"
