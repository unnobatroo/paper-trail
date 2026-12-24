import { describe, expect, it } from "vitest"

import { placesOf } from "@/hooks/use-marked-words"
import { searchIndex, toPromises, wordsFound } from "@/lib/promises"
import { candidate, row } from "@/test/fixtures"

const TITLE = "Fák, zöldfelületek nyilvántartása"
const index = searchIndex(
  toPromises([row({ topic: "green", verdict: "gap", group: [candidate({ id: 1, review_status: "accepted", normalized_title: TITLE })] })], [{ code: "green", label: "Trees and parks" }]),
)

describe("the words a search found", () => {
  const marked = (text: string) => {
    const title = document.createElement("p")
    title.textContent = TITLE
    return placesOf(wordsFound(index, text), [title]).map(String)
  }

  it.each([
    ["accents left out", "fak", ["Fák"]],
    ["the start of a word", "zold", ["zöldfelületek"]],
    ["a slip of the finger", "nyilvantartasq", ["nyilvántartása"]],
    ["only its topic's English name, which is not on the page", "trees", []],
    ["nothing typed", " ", []],
  ])("are marked as they are written: %s", (_, text, words) => expect(marked(text)).toEqual(words))
})
