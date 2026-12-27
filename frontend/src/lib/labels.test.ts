import { describe, expect, it } from "vitest"

import { counted, displayTitle, evidenceKind, goal, isSentence, money, pageLink, saysMore } from "@/lib/labels"
import { rowTitle, shown } from "@/lib/rows"
import { candidate, row } from "@/test/fixtures"

describe("displayTitle", () => {
  it("strips Markdown characters and edge punctuation the model leaves in", () => {
    expect(displayTitle("  **– Fák ültetése:** ")).toBe("Fák ültetése")
    expect(displayTitle(null)).toBe("")
  })
})

describe("goal", () => {
  it("is a dash when nothing is known", () => {
    expect(goal({})).toBe("–")
  })
  it("joins target and deadline", () => {
    expect(goal({ target_value: 100, unit: "fa", deadline_year: 2027 })).toBe("100 fa by 2027")
    expect(goal({ deadline_year: 2030 })).toBe("2030")
    expect(goal({ target_value: 40, unit: "%", timeframe: "2030-ig" })).toBe("40 % by 2030-ig")
  })
})

describe("pageLink", () => {
  it("opens the PDF at the page when the document has a URL", () => {
    expect(pageLink("https://x.org/s.pdf#old", 7)).toBe("https://x.org/s.pdf#page=7")
    expect(pageLink(undefined, 7)).toBeUndefined()
  })
})

describe("counted", () => {
  it("names one, or several", () => {
    expect([0, 1, 2].map((n) => counted(n, "match", "matches"))).toEqual(["0 matches", "1 match", "2 matches"])
    expect(counted(2, "promise")).toBe("2 promises")
  })
})

describe("money and evidenceKind", () => {
  it("writes each amount in its own currency", () => {
    // whatever the deployment's currency (Intl puts no-break spaces in)
    const plain = (s: string) => s.replace(/\s/g, " ")
    expect(plain(money("2000000", "HUF", "en-GB"))).toBe("HUF 2,000,000")
    expect(plain(money("2500000.0", "GBP", "en-GB"))).toBe("£2,500,000")
    expect(plain(money("1500.50", "EUR", "de-DE"))).toBe("1.500,50 €")
    expect(money(null, "HUF")).toBe("")
    // exact past a float's precision
    expect(plain(money("9007199254740993", "EUR", "en-GB"))).toBe("€9,007,199,254,740,993")
  })
  it.each([
    ["A Bizottság döntött 2024. április 8-i ülésén.", true],
    ["Mondja el!\n", true],
    ["„A munka elkészült.”", true],
    ["És így tovább…", true],
    ["Településképi bejelentési eljárás lefolytatása", false],
    ["Az alábbi feladatokra hirdetett eljárást:", false],
    ["", false],
  ])("tells a sentence from an item of a list: %s", (text, is) => expect(isSentence(text)).toBe(is))
  it("tells planning documents from project pages", () => {
    expect(evidenceKind("https://x.hu/klimastrategia.pdf", "")).toBe("Strategy / report")
    expect(evidenceKind("https://x.hu/fasor", "Utcafásítás")).toBe("Project / update")
  })
})

describe("rows", () => {
  it("shows the picked mention, else the first open one, else the first", () => {
    const r = row({ group: [candidate({ id: 1, review_status: "accepted" }), candidate({ id: 2 })] })
    expect(shown(r).id).toBe(2)
    expect(shown(r, 1).id).toBe(1)
    expect(shown(r, 99).id).toBe(2)
  })

  it("puts the English reading aid first only when asked", () => {
    const note = { title_en: "Planting trees" } as never
    const r = row({ group: [candidate({ note })] })
    expect(rowTitle(r, true)).toBe("Planting trees · Fák ültetése")
    expect(rowTitle(r, false)).toBe("Fák ültetése")
  })

})

it("knows a passage that only repeats its source's title", () => {
  expect(saysMore("Somogyi Béla utca megújítása Somogyi Béla utca megújítása Utolsó frissítés: 2022. 02. 01.", "Somogyi Béla utca megújítása")).toBe(false)
  expect(saysMore("Somogyi Béla utca megújítása. Az utca mindkét oldalán új fákat ültettünk a tavasszal.", "Somogyi Béla utca megújítása")).toBe(true)
  expect(saysMore("Új fák.", null)).toBe(true)
})
