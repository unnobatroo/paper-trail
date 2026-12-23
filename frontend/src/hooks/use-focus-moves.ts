import { useCallback, useEffect, useRef } from "react"
import { useNavigationType } from "react-router"

/**
 * Moves focus when what had it goes away, so a keyboard or screen reader user goes on from there
 * and not from the top of the page: into the review when a link led here, and to the next detail
 * after a decision. Returns the function to call when a decision was made.
 */
export function useFocusMoves(detailId: number | null | undefined) {
  const arrivedByLink = useRef(useNavigationType() === "PUSH")
  useEffect(() => {
    if (arrivedByLink.current) document.getElementById("main")?.focus({ preventScroll: true })
    arrivedByLink.current = false
  }, [])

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
