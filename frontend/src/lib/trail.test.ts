import { describe, expect, it } from "vitest"

import type { TrailRow, WorkspaceRow } from "@/api/client"
import { inDateOrder, lastSearched, pagesConfirmed, pathOf, siteOf, sourcesOf, titleOf, nameOf } from "@/lib/trail"

const source = (id: number, published_on: string | null, status_hint = "unknown") => ({ id, published_on, status_hint })

/** A trail of sources, each with the relationship a person gave it. */
const trail = (...sources: [ReturnType<typeof source>, string][]) =>
  ({ evidence: sources.map(([ev]) => ev), relationships: sources.map(([, r]) => r), link_ids: sources.map(([ev]) => ev.id), confirmed_at: sources.map(([ev]) => `2026-12-0${ev.id}`), saved_copies: sources.map(() => null) }) as unknown as TrailRow

describe("a trail's sources", () => {
  const t = trail(
    [source(1, null), "supporting"],
    [source(2, "2025-03-01", "completed"), "direct_implementation"],
    [source(3, "2024-01-01"), "budget"],
    [source(4, "2023-01-01", "completed"), "probably_unrelated"],
  )

  it("run by the day they were published, undated last, unrelated apart, each keeping what was said of it", () => {
    const { counted, unrelated } = inDateOrder(t)
    expect(counted.map((s) => [s.ev.id, s.bucket, s.confirmedAt])).toEqual([
      [3, "Budget", "2026-12-03"],
      [2, "Direct evidence", "2026-12-02"],
      [1, "Supporting", "2026-12-01"],
    ])
    expect(unrelated.map((s) => s.ev.id)).toEqual([4])
  })

  it("show a promise is moving only as direct evidence or as money for it", () => {
    const { proof, others } = sourcesOf({ trail: [t, trail([source(5, "2022-01-01"), "related_but_indirect"])] } as unknown as WorkspaceRow)
    expect(proof.map((s) => s.ev.id)).toEqual([3, 2])
    expect(others.map((s) => s.ev.id)).toEqual([1, 4, 5])
  })
})

describe("lastSearched", () => {
  it("is the latest search, and nothing for one never searched", () => {
    const searched = (...days: (string | null)[]) => ({ commitments: days.map((searched_at) => ({ searched_at })) }) as unknown as WorkspaceRow
    expect(lastSearched(searched("2026-12-01", null, "2026-12-03"))).toBe("2026-12-03")
    expect(lastSearched(searched(null))).toBeUndefined()
  })
})

describe("siteOf", () => {
  it("is the site's name, or the address itself when it isn't one", () => {
    expect(siteOf("https://www.jozsefvaros.hu/hirek/1")).toBe("jozsefvaros.hu")
    expect(siteOf("nowhere")).toBe("nowhere")
  })
})

describe("pagesConfirmed", () => {
  it("counts a page once, however many promises it speaks of", () => {
    const row = (...urls: string[]) => ({ trail: [{ evidence: urls.map((url) => ({ url })) }] }) as unknown as WorkspaceRow
    const read = pagesConfirmed([row("https://jozsefvaros.hu/a", "https://rev8.hu/"), row("https://jozsefvaros.hu/a", "https://jozsefvaros.hu/b")])
    expect([...read]).toEqual([["jozsefvaros.hu", 2], ["rev8.hu", 1]])
  })
})

describe("where on its site a page is", () => {
  it.each([
    ["https://x.hu/hirek/fel%C3%BAj%C3%ADt%C3%A1s/", "/hirek/felújítás"],
    ["https://x.hu/?id=7", "/?id=7"],
    ["https://x.hu/a?next=/", "/a?next=/"],
    ["https://x.hu/", ""],
    ["https://x.hu/100%-os", "/100%-os"],
    // turns what follows around
    ["https://x.hu/%E2%80%AEfdp.exe", "/%E2%80%AEfdp.exe"],
    ["no address", ""],
  ])("%s", (url, path) => expect(pathOf(url)).toBe(path))
})

it("reads the name of a file as words, and leaves a title alone", () => {
  expect(titleOf({ title: "i-2-kerekparos-kozlekedes-2026-pdf.pdf", url: "https://x.hu/a" })).toBe("I 2 kerekparos kozlekedes 2026")
  expect(titleOf({ title: "Illés utca felújítása", url: "https://x.hu/a" })).toBe("Illés utca felújítása")
  expect(titleOf({ title: "", url: "https://www.x.hu/a" })).toBe("x.hu")
})

it("puts a decision's number first, and says a doubled word once", () => {
  expect(nameOf({ title: "174/2020 Képviselő-testületi határozat Határozat a pályázatról", url: "" })).toEqual({ number: "174/2020", name: "Képviselő-testületi határozat a pályázatról" })
  expect(nameOf({ title: "Illés utca felújítása", url: "" })).toEqual({ number: "", name: "Illés utca felújítása" })
})
