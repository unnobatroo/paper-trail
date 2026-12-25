import type { MouseEvent } from "react"

/** A click on a link to a page of the app: go there without a reload, unless a new tab, a window or a download was asked for. */
export const inApp = (go: () => void) => (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
  e.preventDefault()
  go()
}
