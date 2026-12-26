import { CircleCheckIcon, CircleDashedIcon, CircleIcon, EyeIcon, FlagIcon, type LucideIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"

/** What the record says about one promise. The API decides it; this is its wording. */
export type Result = NonNullable<WorkspaceRow["verdict"]>

type Wording = {
  key: Result
  icon: LucideIcon
  /** Beside a promise in a list. */
  label: string
  /** On its own page. */
  sentence: string
  /** How that was decided. */
  why: string
}

/** In the order the promises are listed: what is known first, then what is still open. */
export const RESULTS: Wording[] = [
  { key: "done", icon: CircleCheckIcon, label: "Evidence it’s done", sentence: "We found evidence that this is done.", why: "A person read the sources and decided that the whole promise is done." },
  { key: "progress", icon: CircleCheckIcon, label: "Evidence found", sentence: "We found evidence that this is moving.", why: "A person read the source and confirmed that it shows work on this promise." },
  { key: "reported", icon: FlagIcon, label: "Council reports progress", sentence: "The council says this is moving.", why: "The council’s own progress report says so. We found no independent evidence of progress yet." },
  { key: "review", icon: EyeIcon, label: "Being checked", sentence: "We found something. A person still has to read it.", why: "The search found sources that look close. They stay out until a person has read them." },
  { key: "gap", icon: CircleIcon, label: "No evidence found yet", sentence: "No evidence found yet.", why: "We searched official websites and confirmed nothing that shows work on this. The council may still have done it." },
  { key: "unsearched", icon: CircleDashedIcon, label: "Not looked up yet", sentence: "We haven’t looked this one up yet.", why: "The search for this one hasn’t run yet." },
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
