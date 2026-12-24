import { useCallback, useState } from "react"

/** Whether a picture is there to be seen, and what its `img` needs to tell. One the browser still has is there from the start. */
export function useLoaded() {
  const [loaded, setLoaded] = useState(false)
  const ref = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete && img.naturalWidth) setLoaded(true)
  }, [])
  return [loaded, { ref, onLoad: () => setLoaded(true) }] as const
}
