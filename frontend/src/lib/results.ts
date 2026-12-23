import type { WorkspaceRow } from "@/api/client"

/** What the record says about one promise. The API decides it; this is its wording. */
export type Result = NonNullable<WorkspaceRow["verdict"]>

type Wording = {
  key: Result
  /** Beside a promise in a list. */
  label: string
  /** On its own page. */
  sentence: string
}

/** In the order the promises are listed: what is known first, then what is still open. */
export const RESULTS: Wording[] = [
  { key: "done", label: "Evidence it’s done", sentence: "We found evidence that this is done." },
  { key: "progress", label: "Evidence found", sentence: "We found evidence that this is moving." },
  { key: "review", label: "Being checked", sentence: "We found something. A person still has to read it." },
  { key: "gap", label: "No evidence found yet", sentence: "No evidence found yet." },
  { key: "unsearched", label: "Not looked up yet", sentence: "We haven’t looked this one up yet." },
]

const BY_KEY = new Map(RESULTS.map((r) => [r.key, r]))
export const resultWording = (key: Result): Wording => BY_KEY.get(key)!

/** Whether a promise may show proof: only its result decides, never the sources beside it. */
export const isProven = (result: Result): boolean => result === "done" || result === "progress"
