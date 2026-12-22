import { useCallback, useEffect, useRef, type RefObject } from "react"

import type { View } from "@/hooks/use-workspace-address"

/**
 * Moves focus when what had it goes away, so a keyboard or screen reader user goes on from there
 * and not from the top of the page: to the new view's heading after a switch, and to the next
 * detail after a decision. Returns the function to call when a decision was made.
 */
export function useFocusMoves({ arrivingRef, view, publishedTitle, detailId }: {
  arrivingRef: RefObject<boolean>
  view: View
  publishedTitle: string | undefined
  detailId: number | null | undefined
}) {
  useEffect(() => {
    if (!arrivingRef.current) return
    // a new view starts at its top; on a phone it's the page that scrolls, not the view
    document.documentElement.scrollTop = 0
    // a heading appears once its data has loaded; until then, the view itself
    const title = document.getElementById(view === "review" ? "main" : `${view}-title`)
    ;(title ?? document.getElementById("main"))?.focus({ preventScroll: true })
    // a commitment that is still loading gets its focus when it comes (publishedTitle changes)
    arrivingRef.current = !title && view === "commitment"
  }, [arrivingRef, view, publishedTitle])

  // the control that made a decision goes away with it: focus moves to what comes next
  const decided = useRef(false)
  useEffect(() => {
    if (!decided.current) return
    decided.current = false
    ;(document.querySelector<HTMLElement>("[data-detail-title]") ?? document.getElementById("main"))?.focus({ preventScroll: true })
  }, [detailId])
  return useCallback(() => {
    decided.current = true
  }, [])
}
