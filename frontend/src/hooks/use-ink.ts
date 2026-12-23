import { useEffect, useMemo, useRef, type RefObject } from "react"
import { getStroke } from "perfect-freehand"

/** Ink stays this long, and is gone after fading for the last part of it. In ms. */
const LASTS = 3200
const FADES = 700

type Dot = { x: number; y: number; at: number }

/** Ink on a canvas, in the canvas's own colour. It fades by itself, so the desk never gets messy, and only runs while there is some. */
export function useInk(canvas: RefObject<HTMLCanvasElement | null>, width: number) {
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])

  return useMemo(() => {
    let lines: Dot[][] = []

    const paint = () => {
      const sheet = canvas.current
      const pen = sheet?.getContext("2d")
      if (!sheet || !pen) return
      const now = performance.now()
      const scale = window.devicePixelRatio
      const size = { width: Math.round(sheet.clientWidth * scale), height: Math.round(sheet.clientHeight * scale) }
      if (sheet.width !== size.width || sheet.height !== size.height) Object.assign(sheet, size)

      pen.setTransform(scale, 0, 0, scale, 0, 0)
      pen.clearRect(0, 0, sheet.clientWidth, sheet.clientHeight)
      pen.fillStyle = getComputedStyle(sheet).color
      lines = lines.map((dots) => dots.filter((dot) => now - dot.at < LASTS)).filter((dots) => dots.length > 0)
      for (const dots of lines) {
        pen.globalAlpha = Math.min(1, (LASTS - (now - dots.at(-1)!.at)) / FADES)
        pen.beginPath()
        for (const [x, y] of getStroke(dots, { size: width, thinning: 0.35, smoothing: 0.6, streamline: 0.4 })) pen.lineTo(x, y)
        pen.fill()
      }
      frame.current = lines.length ? requestAnimationFrame(paint) : 0
    }

    return {
      startLine: () => {
        lines.push([])
      },
      draw: (x: number, y: number) => {
        lines.at(-1)?.push({ x, y, at: performance.now() })
        if (!frame.current) frame.current = requestAnimationFrame(paint)
      },
    }
  }, [canvas, width])
}
