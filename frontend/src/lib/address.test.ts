import { describe, expect, it } from "vitest"

import { movedAddress } from "@/lib/address"

describe("movedAddress", () => {
  it.each([
    ["", "/promises"],
    ["?view=overview", "/promises"],
    ["?view=overview&record=gap&since=2026-12-01", "/promises?record=gap&since=2026-12-01"],
    ["?record=gap", "/promises?record=gap"],
    ["?view=commitment&row=45", "/promises/45"],
    ["?view=commitment", "/promises"],
    ["?view=review", "/review"],
    ["?view=review&stage=search&row=2", "/review?stage=search&row=2"],
    // the first links named no view at all
    ["?stage=confirm", "/review?stage=confirm"],
    ["?row=7", "/review?row=7"],
    ["?q=fa", "/review?q=fa"],
  ])("takes %j to %s", (old, now) => expect(movedAddress(old)).toBe(now))

  it("never lets an old address lead out of the site", () => {
    expect(movedAddress("?view=commitment&row=//example.org")).toBe("/promises/%2F%2Fexample.org")
  })
})
