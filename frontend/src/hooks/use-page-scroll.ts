import { useEffect, useLayoutEffect, useRef } from "react"
import { useLocation, useNavigationType } from "react-router"

/**
 * Where each page was scrolled to, for Back and Forward to return to. The browser's own memory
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
    if (arrivedBy === "POP") window.scrollTo(0, places.current.get(key) ?? 0)
    const remember = () => places.current.set(key, window.scrollY)
    window.addEventListener("scroll", remember, { passive: true })
    return () => window.removeEventListener("scroll", remember)
  }, [key, arrivedBy])
}
