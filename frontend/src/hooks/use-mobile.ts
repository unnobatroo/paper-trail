import * as React from "react"

// the same as the `compact` variant in index.css. in rem, so it also holds for larger text
const COMPACT = "(width < 52rem), (height < 31.25rem)"

/** A phone, upright or on its side, a small tablet, or a page zoomed in as far: no room for a list and a detail side by side. */
export function useIsMobile() {
  // read the viewport now, not after the first effect: until then a phone would count as a
  // desktop, and prefetching or opening a row would already have started
  const [isMobile, setIsMobile] = React.useState(() => window.matchMedia(COMPACT).matches)

  React.useEffect(() => {
    const mql = window.matchMedia(COMPACT)
    const onChange = () => setIsMobile(mql.matches)
    mql.addEventListener("change", onChange)
    onChange()
    return () => mql.removeEventListener("change", onChange)
  }, [])

  return isMobile
}
