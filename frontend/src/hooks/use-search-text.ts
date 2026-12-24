import { useCallback, useEffect, useState } from "react"
import { useLocation, useNavigationType, useSearchParams } from "react-router"

/** Safari allows about a hundred address changes in half a minute, so the address waits for a pause. */
const PAUSE = 250 // ms

/**
 * The text of a search box and its `q` in the address. The box keeps its own text, so typing isn't
 * held back; the address follows, where the page has one for it.
 */
export function useSearchText(inAddress = true) {
  const [params, setParams] = useSearchParams()
  const q = params.get("q") ?? ""
  const [text, setText] = useState(q)

  // another page, or Back, brings its own search; a changed filter leaves the text alone
  const { key } = useLocation()
  const [arrivedAt, setArrivedAt] = useState(key)
  const replaced = useNavigationType() === "REPLACE"
  if (key !== arrivedAt) {
    setArrivedAt(key)
    if (!replaced) setText(q)
  }

  const write = useCallback(
    (value: string) =>
      setParams((p) => {
        if (value) p.set("q", value)
        else p.delete("q")
        return p
      }, { replace: true }),
    [setParams],
  )
  // Only when the text differs from the address: writing an unchanged q would rebuild the address
  // from stale params and wipe whatever was set since, such as the open row.
  useEffect(() => {
    if (!inAddress || text.trim() === q) return
    const timer = setTimeout(() => write(text.trim()), PAUSE)
    return () => clearTimeout(timer)
  }, [inAddress, text, q, write])

  return { q, text, setText }
}
