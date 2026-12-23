import type { CityPromise } from "@/lib/promises"
import { isProven } from "@/lib/results"
import { verified } from "@/lib/rows"
import { sourcesOf, type Recorded } from "@/lib/trail"

export type Example = {
  promise: CityPromise | undefined
  /** Confirmed sources to show for it, the ones that prove it first. Often none. */
  sources: Recorded[]
  /** The one that shows it, when a person found one. */
  proof: Recorded | undefined
}

/** How many words a person would type to look something up. */
const TYPED_WORDS = 4

/** The promise that shows how the site works: one with proof if there is any, then one whose sentence was found on its page. */
export function chooseExample(promises: CityPromise[]): Example {
  const proven = promises.filter((p) => isProven(p.result) && sourcesOf(p.row).proof.length > 0)
  const found = (all: CityPromise[]) => all.find((p) => verified(p.mention))
  const promise = found(proven) ?? proven[0] ?? found(promises) ?? promises[0]
  if (!promise) return { promise: undefined, sources: [], proof: undefined }
  const { proof, others } = sourcesOf(promise.row)
  return { promise, sources: [...proof, ...others], proof: isProven(promise.result) ? proof[0] : undefined }
}

/** What someone might type to find it. */
export const lookedUp = (promise: CityPromise | undefined): string =>
  promise?.title.toLowerCase().split(/\s+/).slice(0, TYPED_WORDS).join(" ").replace(/[^\p{L}\p{N}]+$/u, "") ?? ""
