import { useCallback, useEffect, useRef, useState, type RefObject } from "react"

import type { CityPromise } from "@/lib/promises"
import { READING } from "@/lib/reading"

const LOOKS_UP_AFTER = 2400 // ms

/**
 * Where on the screen the marker is while it runs along a promise's sentence, for the mascot to
 * read along. Undefined once it is done, so the mascot looks at the visitor again.
 */
export function useReadAlong(promise: CityPromise, sheet: RefObject<HTMLElement | null>) {
  const [readId, setReadId] = useState<number>()
  const started = useRef(0)
  useEffect(() => {
    started.current = performance.now() + READING.delay * 1000
    const timer = setTimeout(() => setReadId(promise.id), LOOKS_UP_AFTER)
    return () => clearTimeout(timer)
  }, [promise.id])

  const { lines } = promise
  const point = useCallback(() => {
    const page = sheet.current?.getBoundingClientRect()
    if (!page) return
    const share = (performance.now() - started.current) / (READING.duration * 1000)
    const at = Math.max(0, Math.min(0.999, share)) * lines.length
    const line = lines[Math.floor(at)]
    return { x: page.x + (line.x + line.w * (at % 1)) * page.width, y: page.y + line.y * page.height }
  }, [lines, sheet])

  return lines.length && readId !== promise.id ? point : undefined
}
