import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { useNavigate, useNavigationType, useViewTransitionState } from "react-router"

import type { Go, Lifted } from "@/lib/site-navigation"
import { sideOf, slides, viewOf, type View } from "@/lib/view"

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
      if (slides(view, next)) return void navigate(to, { viewTransition: true })
      const page = document.querySelector<HTMLElement>(`main[data-view=${view}]`)
      leave()
      // the page being left keeps its place while it fades, though the window goes back to the top
      if (page && next !== view) page.style.translate = `0 ${-window.scrollY}px`
      window.scrollTo(0, 0)
      void navigate(to)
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

/** Tells the stylesheet how the browser's transition between two pages should look, for as long as it runs. */
export function usePageTransition(pathname: string, view: View, from: View | undefined) {
  const running = useViewTransitionState(pathname)
  useLayoutEffect(() => {
    const { dataset } = document.documentElement
    if (!running || !from) return
    // the router also starts one on the way back between two other pages: nothing to see there
    dataset.going = slides(from, view) ? sideOf(from, view) : "at-once"
    return () => {
      delete dataset.going
    }
  }, [running, from, view])
}

/** After a move focus goes to the new page's heading, or on into the search. On a first visit it stays where the browser puts it. */
export function useFocusAfterNavigation(pathname: string, view: View, typing = false) {
  const last = useRef(pathname)
  useEffect(() => {
    if (last.current === pathname) return
    last.current = pathname
    const target = typing ? document.querySelector<HTMLElement>("main[data-view=list] input") : pageHeading(view)
    target?.focus({ preventScroll: true })
  }, [pathname, view, typing])
}
