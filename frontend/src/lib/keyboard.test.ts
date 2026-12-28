import { expect, it, vi } from "vitest"

import { followKeyboard } from "@/lib/keyboard"

it("knows how much the keyboard covers, and doesn't take zooming in for one", () => {
  const seen = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0, scale: 1 })
  vi.stubGlobal("visualViewport", seen)
  followKeyboard()
  const covered = (now: Partial<typeof seen>) => {
    Object.assign(seen, now).dispatchEvent(new Event("resize"))
    return document.documentElement.style.getPropertyValue("--keyboard")
  }
  expect(covered({ height: window.innerHeight - 300 })).toBe("300px")
  expect(covered({ offsetTop: 100 })).toBe("200px")
  expect(covered({ scale: 2, offsetTop: 0, height: window.innerHeight / 2 })).toBe("0px")
  expect(covered({ scale: 1, height: window.innerHeight })).toBe("0px")
  vi.unstubAllGlobals()
})
