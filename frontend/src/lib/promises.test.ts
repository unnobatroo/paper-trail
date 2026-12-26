import { describe, expect, it } from "vitest"

import { asDay, type ListFilter } from "@/lib/filters"
import { calmTitle, findPromises, promiseOf, searchIndex, sentenceBox, toPromises } from "@/lib/promises"
import { candidate, promise, row } from "@/test/fixtures"

const ANY: ListFilter = { results: [], topics: [], by: null, due: null, since: asDay(null) }
const TOPICS = [{ code: "green", label: "Trees and parks" }]

const confirmed = (id: number, over = {}, mention = {}) => row({ group: [candidate({ id, review_status: "accepted", ...mention })], verdict: "gap", ...over })

describe("toPromises", () => {
  it("keeps the ones a person confirmed, those with evidence first, each with its lines on the page", () => {
    const box = { x: 0.1, y: 0.2, w: 0.5, h: 0.02 }
    const map = { document_id: 1, image_url: "/map", pages: 9, columns: 3, page_width: 10, page_height: 14, marks: [{ candidate_id: 2, page: 6, boxes: [box] }] }
    const promises = toPromises([row(), confirmed(2), confirmed(3, { verdict: "progress" })], TOPICS, map as never)
    expect(promises.map((p) => [p.id, p.lines])).toEqual([[3, []], [2, [box]]])
  })
})

describe("a search", () => {
  const all = toPromises([
    confirmed(1, { topic: "green" }),
    confirmed(2, {}, { normalized_title: "Napelemek telepítése", source_excerpt: "Napelemek az iskolák tetején" }),
  ], TOPICS)
  const find = (text: string, filter = ANY) => findPromises(all, searchIndex(all), filter, text).map((p) => p.id)

  it.each([
    ["accents left out", "fak", [1]],
    ["the start of a word", "napel", [2]],
    ["a slip of the finger", "napelenek", [2]],
    ["the topic's English name", "trees", [1]],
    ["every word, not any", "napelemek kerületben", []],
    ["only spaces", "  ", [1, 2]],
  ])("finds by %s", (_, text, ids) => expect(find(text)).toEqual(ids))

  it("keeps to the filter", () => expect(find("", { ...ANY, topics: [TOPICS[0]] })).toEqual([1]))
})

describe("promiseOf", () => {
  it("finds a promise by any mention of it", () => {
    const p = promise(1, { row: row({ group: [candidate({ id: 1 }), candidate({ id: 8 })] }) })
    expect(promiseOf([p], 8)).toBe(p)
    expect(promiseOf([p], 9)).toBeUndefined()
  })
})

describe("calmTitle", () => {
  it("lowers a title in capitals only", () => {
    expect(calmTitle("NINCS UTCA ZÖLD NÉLKÜL")).toBe("Nincs utca zöld nélkül")
    expect(calmTitle("fák a VIII. kerületben")).toBe("Fák a VIII. kerületben")
  })
})

describe("sentenceBox", () => {
  it("reaches around every line", () => {
    const box = sentenceBox([{ x: 0.5, y: 0.2, w: 0.4, h: 0.02 }, { x: 0.1, y: 0.22, w: 0.3, h: 0.02 }])
    expect(Object.values(box).map((n) => Math.round(n * 100))).toEqual([10, 20, 80, 4])
  })
})
