/** How far each page and list was scrolled, and which groups were folded, for as long as the tab is open. A visit has its own key, a list its name. */
const KEY = "paper-trail.places"

const read = (): [string, unknown][] => {
  // a page opened anew starts at its top
  if ((performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "navigate") return []
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as [string, unknown][]
  } catch {
    return [] // no storage, or not ours
  }
}

const places = new Map<string, unknown>(read())

// a reload keeps them too
window.addEventListener("pagehide", () => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify([...places].slice(-60)))
  } catch { /* without storage a reload starts at the top */ }
})

export const placeOf = <T,>(name: string) => places.get(name) as T | undefined
export const keepPlace = (name: string, value: unknown) => {
  places.delete(name)
  places.set(name, value)
}
export const forgetPlaces = () => places.clear()

/** For the `ref` of a list that scrolls: it comes back as it was left. */
export const keptPlace = (name: string) => (el: HTMLElement | null) => {
  if (!el) return
  const at = placeOf<number>(name)
  if (at) el.scrollTop = at
  const remember = () => keepPlace(name, el.scrollTop)
  el.addEventListener("scroll", remember, { passive: true })
  return () => el.removeEventListener("scroll", remember)
}
