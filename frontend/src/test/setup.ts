import "@testing-library/jest-dom/vitest"
import { cleanup, configure } from "@testing-library/react"
import { afterEach, beforeEach, vi } from "vitest"

import { ACCOUNT } from "@/api/client"
import { forgetPlaces } from "@/lib/places"

// a busy machine can take longer than the usual second to draw a whole page
configure({ asyncUtilTimeout: 5_000 })

// a reviewer, unless a test logs out
beforeEach(() => localStorage.setItem(ACCOUNT, "anna"))

afterEach(() => {
  cleanup()
  localStorage.clear()
  forgetPlaces()
  vi.unstubAllGlobals()
})

// jsdom has no matchMedia; the theme provider and the mobile hook both ask for it.
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
})

// Base UI measures elements.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// Things that move when they come into view; here nothing does.
globalThis.IntersectionObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof IntersectionObserver

// jsdom draws nothing, so a path has no length; rough-notation asks for it.
Object.defineProperty(SVGElement.prototype, "getTotalLength", { writable: true, value: () => 0 })
