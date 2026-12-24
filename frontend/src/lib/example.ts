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

/** Named by a project number ("KEHOP-1.2.1-18…"), which nobody would type. */
const CODE = /^\p{Lu}[\p{Lu}\d]*[-.]\d/u

/** The promise that shows how the site works: one with proof if there is any, then one whose sentence was found on its page. */
export function chooseExample(promises: CityPromise[]): Example {
  const proven = promises.filter(proofOf)
  const found = (all: CityPromise[]) => {
    const there = all.filter((p) => verified(p.mention))
    return there.find((p) => !CODE.test(p.title) && !p.row.contract_changed) ?? there[0]
  }
  const promise = found(proven) ?? proven[0] ?? found(promises) ?? promises[0]
  if (!promise) return { promise: undefined, sources: [], proof: undefined }
  const { proof, others } = sourcesOf(promise.row)
  return { promise, sources: [...proof, ...others], proof: proofOf(promise) }
}

/** The source that proves it. The council's word about its own work is no example of that. */
const proofOf = ({ result, row }: CityPromise) => (isProven(result) ? sourcesOf(row).proof.find((s) => !s.ev.progress_report) : undefined)

/** What someone might type to find it. */
export const lookedUp = (promise: CityPromise | undefined): string =>
  promise?.title.toLowerCase().split(/\s+/).slice(0, TYPED_WORDS).join(" ").replace(/[^\p{L}\p{N}]+$/u, "") ?? ""
