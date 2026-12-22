import type { MouseEvent } from "react"

/** A click on a link to a page of the app: go there without a reload, unless a new tab or window was asked for. */
export const inApp = (go: () => void) => (e: MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
  e.preventDefault()
  go()
}

/** The address of a commitment's own page. A row is found by any of its mentions, so it stays valid. */
export const commitmentPath = (rowId: number) => `?view=commitment&row=${rowId}`
