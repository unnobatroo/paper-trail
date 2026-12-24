import { useCallback, useState } from "react"

import type { VerdictStamp } from "@/lib/verdict-stamp"

/** What was just decided leaves the desk under its stamp, and the next one waits for it, unless the reviewer goes on. */
export function useLeaving() {
  const [stamp, setStamp] = useState<VerdictStamp | null>(null)
  const [skipped, setSkipped] = useState(0)
  /** The rest of the leaving is left out: the next one is there at once. */
  const skip = useCallback(() => {
    setStamp(null)
    setSkipped((n) => n + 1)
  }, [])
  return { stamp, setStamp, skipped, skip }
}
