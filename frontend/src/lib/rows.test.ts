import { describe, expect, it } from "vitest"

import { folio } from "@/components/ledger"
import { confirmed, firstPage, repeatsTitle, rowCleanTitle, rowQuote } from "@/lib/rows"
import { candidate, row } from "@/test/fixtures"

describe("firstPage", () => {
  it("is the lowest page of any mention, whichever mention is shown", () => {
    const r = row({ group: [candidate({ id: 1, source_page: 138 }), candidate({ id: 2, source_page: 6 })] })
    expect(firstPage(r)).toBe(6)
  })
})

describe("row titles and quotes", () => {
  it("names a row in public by the mention a person confirmed, not by one still open", () => {
    const r = row({
      title: "M1.1",
      group: [
        candidate({ id: 1, code: "M1.1", review_status: "unreviewed", source_excerpt: "Still open." }),
        candidate({ id: 2, code: "M1.1", review_status: "accepted", source_excerpt: "Confirmed." }),
      ],
    })
    expect(rowCleanTitle(r, confirmed(r))).toBe("Confirmed.")
  })

  it("names a row whose title is only a plan code by its quote's first sentence, and shows the rest under it", () => {
    const m = candidate({
      normalized_title: "M1.1.2",
      code: "M1.1.2",
      source_excerpt: "Az egyedi fűtésrendszereknél a távhő hatékonyabb. A fővárosi levegőminőség javul.",
    })
    const r = row({ group: [m] })
    expect(rowCleanTitle(r, m)).toBe("Az egyedi fűtésrendszereknél a távhő hatékonyabb.")
    expect(rowQuote(r, m)).toBe("A fővárosi levegőminőség javul.")
  })

  it("does not end the first sentence at a district or a date ordinal", () => {
    const m = candidate({ normalized_title: "M1.1.2", code: "M1.1.2", source_excerpt: "A III. kerület 2025. június végéig fejleszti a távhőt. Javul a levegő." })
    const r = row({ group: [m] })
    expect(rowCleanTitle(r, m)).toBe("A III. kerület 2025. június végéig fejleszti a távhőt.")
    expect(rowQuote(r, m)).toBe("Javul a levegő.")
  })

  it("keeps a real title and its quote as they are", () => {
    const m = candidate({ normalized_title: "ESCO konstrukció", source_excerpt: "ESCO konstrukció kidolgozása, hitelek esetében." })
    const r = row({ group: [m] })
    expect(rowCleanTitle(r, m)).toBe("ESCO konstrukció")
    expect(rowQuote(r, m)).toBe("ESCO konstrukció kidolgozása, hitelek esetében.")
  })

  it("hides a quote that only repeats the title, plan code and accent encoding aside", () => {
    const decomposed = "ZÖLDINFRASTRUKTÚRA-\nHÁLÓZAT FEJLESZTÉSE”"
    expect(repeatsTitle(decomposed, "ZÖLDINFRASTRUKTÚRA-HÁLÓZAT FEJLESZTÉSE")).toBe(true)
    const m = candidate({ normalized_title: "A1.1. ZÖLDINFRASTRUKTÚRA-HÁLÓZAT FEJLESZTÉSE", code: "A1.1", source_excerpt: decomposed })
    expect(rowQuote(row({ group: [m] }), m)).toBeNull()
  })

  it("cites a passage repeated all over the strategy by its first pages and how many more", () => {
    const pages = [35, 37, 42, 44, 47]
    const r = row({ group: pages.map((p, i) => candidate({ id: i + 1, source_page: p })) })
    expect(folio(r)).toBe("p. 35, 37 +3")
  })
})
