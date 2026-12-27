import { useCallback, useEffect, useState } from "react"

import type { VerdictStamp } from "@/lib/verdict-stamp"

/** What was just decided leaves the desk under its stamp, and the next one waits for it, unless the reviewer goes on. */
export function useLeaving() {
  // null: it goes without a stamp. undefined: nothing is leaving
  const [stamp, setStamp] = useState<VerdictStamp | null>()
  const [skipped, setSkipped] = useState(0)
  /** The next one was called in a moment ago: a second quick press is not yet meant for it. */
  const [hurried, setHurried] = useState(false)
  /** The rest of the leaving is left out: the next one is there at once. */
  const skip = useCallback(() => {
    setStamp(undefined)
    setSkipped((n) => n + 1)
    setHurried(true)
  }, [])
  useEffect(() => {
    if (!hurried) return
    const seen = setTimeout(() => setHurried(false), 350)
    return () => clearTimeout(seen)
  }, [hurried, skipped])
  /** Nothing is leaving any more. */
  const clear = useCallback(() => setStamp(undefined), [])
  /** A click in the list goes there at once, whatever is still leaving the desk. */
  const past = (open: (id: number) => void) => (id: number) => {
    if (stamp) skip()
    open(id)
  }
  return { stamp, setStamp, skipped, hurried, skip, clear, past }
}
