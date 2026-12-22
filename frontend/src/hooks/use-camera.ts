import { useCallback, useEffect, useEffectEvent, useRef, type RefObject } from "react"
import { easeCubicOut } from "d3-ease"
import { select } from "d3-selection"
import "d3-transition" // gives selections their transition()
import { zoom, zoomTransform, type ZoomBehavior, type ZoomTransform } from "d3-zoom"

import type { Box } from "@/lib/surface/box"
import { fitScale, frame, type Inset, type Size } from "@/lib/surface/camera"

const FLIGHT = 520 // ms
/** The closest anyone can get, in pixels for one unit of the surface: a line of a page fills the screen. */
const CLOSEST = 16
/** How far out it goes, as a share of the scale at which everything fits. */
const FURTHEST = 0.7
/** How far past its edge the surface can be moved, as a share of its size. */
const LEEWAY = 0.6

type Options = {
  /** What takes the drags, the wheel and the pinches, and clips the surface. */
  stage: RefObject<HTMLElement | null>
  /** What moves: an element the size of the surface, at the stage's top left corner. */
  surface: RefObject<HTMLElement | null>
  size: Size
  /** What covers the stage's edges, so what is shown stays clear of it. The same object while nothing changes. */
  inset: Inset
  /** On every frame while it moves. Write to elements here; setting state would render on each. */
  onMove?: (camera: ZoomTransform) => void
  /** Once it stands still. */
  onRest?: (camera: ZoomTransform) => void
  /** A person dragged, zoomed or pinched, rather than a flight. */
  onTakeOver?: () => void
}

type Flight = { closest?: number; duration?: number }

const measure = (stage: HTMLElement): Size => ({ width: stage.clientWidth, height: stage.clientHeight })
const wantsStillness = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * The one camera over the surface: drag, wheel and pinch move it, and `flyTo` takes it to a box.
 * It writes to the surface's style itself, so moving never renders anything. What it was last
 * sent to stays in view when the window changes, until a person moves it.
 */
export function useCamera({ stage, surface, size, inset, onMove, onRest, onTakeOver }: Options) {
  const behaviorRef = useRef<ZoomBehavior<HTMLElement, unknown> | null>(null)
  const aimRef = useRef<{ box: Box; closest?: number } | null>(null)

  const started = useEffectEvent((byHand: boolean) => {
    // only while it moves: kept for good, the browser would scale up a blurred picture of it
    select(surface.current).style("will-change", "transform")
    if (!byHand) return
    aimRef.current = null
    onTakeOver?.()
  })
  const moved = useEffectEvent((camera: ZoomTransform) => {
    select(surface.current).style("transform", `translate(${camera.x}px, ${camera.y}px) scale(${camera.k})`)
    onMove?.(camera)
  })
  const rested = useEffectEvent((camera: ZoomTransform) => {
    select(surface.current).style("will-change", null)
    onRest?.(camera)
  })

  /** Move so that a box fills what is clear of the stage. */
  const flyTo = useCallback(
    (box: Box, { closest, duration = FLIGHT }: Flight = {}) => {
      const behavior = behaviorRef.current
      if (!stage.current || !behavior) return
      aimRef.current = { box, closest }
      const there = frame(box, measure(stage.current), inset, closest)
      const target = select(stage.current)
      if (duration === 0 || wantsStillness()) behavior.transform(target.interrupt(), there)
      else behavior.transform(target.transition().duration(duration).ease(easeCubicOut), there)
    },
    [stage, inset],
  )

  /** Closer, or further away with less than 1, around the middle of the stage. */
  const zoomBy = useCallback(
    (factor: number, duration = 260) => {
      const behavior = behaviorRef.current
      if (!stage.current || !behavior) return
      aimRef.current = null
      const target = select(stage.current)
      if (duration === 0 || wantsStillness()) behavior.scaleBy(target.interrupt(), factor)
      else behavior.scaleBy(target.transition().duration(duration), factor)
    },
    [stage],
  )

  /** Where it stands now. */
  const current = useCallback((): ZoomTransform | null => (stage.current ? zoomTransform(stage.current) : null), [stage])

  const refit = useEffectEvent(() => {
    const behavior = behaviorRef.current
    if (!stage.current || !behavior) return
    const fit = fitScale(size, measure(stage.current), inset)
    behavior.scaleExtent([Math.min(fit * FURTHEST, CLOSEST), CLOSEST])
    if (aimRef.current) flyTo(aimRef.current.box, { closest: aimRef.current.closest, duration: 0 })
  })

  useEffect(() => {
    const element = stage.current
    if (!element) return
    const behavior = zoom<HTMLElement, unknown>()
      .extent(() => [[0, 0], [element.clientWidth, element.clientHeight]])
      .on("start", (e) => started(e.sourceEvent !== null))
      .on("zoom", (e) => moved(e.transform))
      .on("end", (e) => rested(e.transform))
    behaviorRef.current = behavior
    const target = select(element)
    // a double click picks a mark twice; it doesn't also zoom
    target.call(behavior).on("dblclick.zoom", null)
    const resizes = new ResizeObserver(() => refit())
    resizes.observe(element)
    return () => {
      resizes.disconnect()
      target.interrupt().on(".zoom", null)
      behaviorRef.current = null
    }
  }, [stage])

  useEffect(() => {
    behaviorRef.current?.translateExtent([
      [-size.width * LEEWAY, -size.height * LEEWAY],
      [size.width * (1 + LEEWAY), size.height * (1 + LEEWAY)],
    ])
    refit()
  }, [size.width, size.height, inset])

  return { flyTo, zoomBy, current }
}
