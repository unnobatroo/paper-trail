import { useCallback, useLayoutEffect, useRef, useState } from "react"

import type { CityPromise } from "@/lib/promises"
import type { Lifted } from "@/lib/site-navigation"

/** A page of the strategy on its way back to where it was picked up. The card it lies in shows a part of it. */
export type Flight = { promise: CityPromise; from: Lifted; card: Lifted; home: HTMLElement }

/** The wall is hung a few frames after the page it is on appears. */
const FRAMES = 12

const onScreen = (element: HTMLElement) => {
  const { top, bottom, width } = element.getBoundingClientRect()
  return width > 0 && bottom > 0 && top < window.innerHeight
}

/** Where a promise's page lies on the list, the desk or the wall, when that can be seen. */
const homeOf = ({ id, page }: CityPromise) =>
  [...document.querySelectorAll<HTMLElement>(`[data-home="${id}"], [data-home-page="${page}"]`)].find(onScreen)

/**
 * The way back from a promise: its page goes to where it lies on the page returned to. Without
 * such a place on screen nothing flies. `leave` is for a move that scrolls first: it is called before.
 */
export function useWayBack(view: string, promise: CityPromise | undefined) {
  const left = useRef<Omit<Flight, "home">>(undefined)
  const [flight, setFlight] = useState<Flight>()

  const leave = useCallback(() => {
    if (!promise) return
    const sheet = document.querySelector("[data-sheet]")
    if (sheet) left.current ??= { promise, from: sheet.getBoundingClientRect(), card: sheet.parentElement!.getBoundingClientRect() }
  }, [promise])
  // the browser's own Back: this runs while the page left still lies there
  useLayoutEffect(() => leave, [view, leave])

  useLayoutEffect(() => {
    const page = left.current
    left.current = undefined
    if (!page || view === "promise") return
    let frame = 0
    const look = (frames: number) => {
      const home = homeOf(page.promise)
      if (home) setFlight({ ...page, home })
      else if (frames) frame = requestAnimationFrame(() => look(frames - 1))
    }
    look(FRAMES)
    return () => {
      cancelAnimationFrame(frame)
      setFlight(undefined)
    }
  }, [view])

  return { leave, flight, landed: useCallback(() => setFlight(undefined), []) }
}
