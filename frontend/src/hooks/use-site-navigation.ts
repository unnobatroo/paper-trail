import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useNavigate, useNavigationType } from "react-router"

import type { Go, Lifted } from "@/lib/site-navigation"
import { viewOf, type View } from "@/lib/view"

/** The heading of the page shown, or of the one asked for while two are on screen. */
export const pageHeading = (view?: View) => document.querySelector<HTMLElement>(`main${view ? `[data-view=${view}]` : ""} h1`)

/** The page the visitor was on before this one. */
export function useCameFrom(pathname: string, view: View): View | undefined {
  const [step, setStep] = useState<{ at: string; view: View; from?: View }>({ at: pathname, view })
  if (step.at !== pathname) setStep({ at: pathname, view, from: step.view })
  return step.from
}

/** Going from one public page to another, and what is taken along. */
export function useSiteNavigation(view: View, leave: () => void) {
  const navigate = useNavigate()
  const arrivedBy = useNavigationType()
  const [taken, setTaken] = useState<{ lifted?: Lifted; typing?: boolean }>({})

  // one function for good: a new one would draw every row of the list again as it leaves
  const now = useRef({ navigate, view, leave })
  useLayoutEffect(() => {
    now.current = { navigate, view, leave }
  })
  const go = useCallback<Go>(
    (to, how = {}) => {
      const { navigate, view, leave } = now.current
      const next = viewOf(new URL(to, location.href).pathname)
      setTaken(how)
      const page = document.querySelector<HTMLElement>(`main[data-view=${view}]`)
      leave()
      // the page being left keeps its place while it fades, though the window goes back to the top
      if (page && next !== view) page.style.translate = `0 ${-window.scrollY}px`
      window.scrollTo(0, 0)
      void navigate(to, { state: how.back ? { back: true } : undefined })
    },
    [],
  )
  // who goes back before it has faded finds it in its own place again
  useLayoutEffect(() => {
    document.querySelector<HTMLElement>(`main[data-view=${view}]`)?.style.removeProperty("translate")
  }, [view])
  // Back and Forward bring nothing along
  return arrivedBy === "PUSH" ? { go, ...taken } : { go }
}

/** After a move focus goes to the new page's heading, or on into the search. On a first visit it stays where the browser puts it; from the review it is a move too. */
export function useFocusAfterNavigation(pathname: string, view: View, typing = false) {
  const arrivedBy = useNavigationType()
  const last = useRef(arrivedBy === "POP" ? pathname : undefined)
  useEffect(() => {
    if (last.current === pathname) return
    last.current = pathname
    const target = typing ? document.querySelector<HTMLElement>("main[data-view=list] input") : pageHeading(view)
    target?.focus({ preventScroll: true })
  }, [pathname, view, typing])
}
