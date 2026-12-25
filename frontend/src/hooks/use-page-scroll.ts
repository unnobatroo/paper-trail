import { useEffect, useLayoutEffect, useRef } from "react"
import { useLocation, useNavigationType } from "react-router"

/**
 * A new page starts at its top; Back and Forward return to where a page was scrolled to. The browser's own memory
 * doesn't do here: it scrolls before the page it returns to is drawn.
 */
export function usePageScroll() {
  const { key } = useLocation()
  const arrivedBy = useNavigationType()
  const places = useRef(new Map<string, number>())

  useEffect(() => {
    const before = history.scrollRestoration
    history.scrollRestoration = "manual"
    return () => {
      history.scrollRestoration = before
    }
  }, [])

  useLayoutEffect(() => {
    if (arrivedBy !== "REPLACE") window.scrollTo(0, places.current.get(key) ?? 0)
    const remember = () => places.current.set(key, window.scrollY)
    window.addEventListener("scroll", remember, { passive: true })
    return () => window.removeEventListener("scroll", remember)
  }, [key, arrivedBy])
}
