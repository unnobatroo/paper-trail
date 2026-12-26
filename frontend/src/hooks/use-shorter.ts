import { useEffect, useLayoutEffect, useRef, useState } from "react"

/** How much shorter a row has to say things to fit where it stands: 0 is in full, `most` the shortest.
 *  Measured, as it depends on the words and numbers in it; `parts` is how many there are. */
export function useShorter(most: number, parts: number) {
  const row = useRef<HTMLDivElement>(null)
  const [shorter, setShorter] = useState(0)

  useLayoutEffect(() => {
    const el = row.current
    if (!el || shorter === most) return
    const measure = () => { if (el.scrollWidth > el.clientWidth) setShorter(shorter + 1) }
    measure()
    // a number grows, or the typeface arrives
    const watch = new ResizeObserver(measure)
    for (const part of [el, ...el.children]) watch.observe(part)
    return () => watch.disconnect()
  }, [shorter, most, parts])

  useEffect(() => {
    let width = innerWidth
    const again = () => {
      if (innerWidth === width) return
      width = innerWidth
      setShorter(0)
    }
    addEventListener("resize", again)
    return () => removeEventListener("resize", again)
  }, [])

  return { row, shorter }
}
