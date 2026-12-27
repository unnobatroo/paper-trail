import { useCallback, useEffect, useLayoutEffect, useRef } from "react"
import { useLocation, useNavigationType } from "react-router"

import { keepPlace, placeOf } from "@/lib/places"
import type { View } from "@/lib/view"

/** Where the list was last left, whatever visit it was. */
const LIST = "all promises"

/**
 * A new page starts at its top; Back, Forward and a link back to the list return to where it was left, with the
 * promise one comes from in sight. The browser's own memory doesn't do here: it scrolls before the page it returns to
 * is drawn. `there`: what the page shows has arrived. The function it gives is called before a move that scrolls.
 */
export function usePageScroll(view: View, there: boolean, promise: number | undefined) {
  const { key: visit, pathname, state } = useLocation()
  // the first visit of every tab has the same key
  const key = `${visit} ${pathname}`
  const arrivedBy = useNavigationType()
  const back = !!(state as { back?: boolean } | null)?.back
  const leaving = useRef(false)
  /** The promise that was open before this page. */
  const last = useRef<number>(undefined)

  useEffect(() => {
    const before = history.scrollRestoration
    history.scrollRestoration = "manual"
    return () => {
      history.scrollRestoration = before
    }
  }, [])

  useLayoutEffect(() => {
    if (!there) return
    leaving.current = false
    if (arrivedBy !== "REPLACE") {
      const place = placeOf<number>(back ? LIST : key) ?? 0
      window.scrollTo(0, place)
      // the ones gone through since then may stand further down
      if (view === "list" && last.current && (back || arrivedBy === "POP"))
        document.querySelector(`main[data-view=list] [data-promise="${last.current}"]`)?.scrollIntoView?.({ block: "nearest" })
    }
    const remember = () => {
      if (leaving.current) return
      keepPlace(key, window.scrollY)
      if (view === "list") keepPlace(LIST, window.scrollY)
    }
    remember()
    window.addEventListener("scroll", remember, { passive: true })
    return () => window.removeEventListener("scroll", remember)
  }, [key, arrivedBy, back, view, there])

  useLayoutEffect(() => {
    last.current = view === "promise" ? promise : undefined
  }, [view, promise])

  return useCallback(() => { leaving.current = true }, [])
}
