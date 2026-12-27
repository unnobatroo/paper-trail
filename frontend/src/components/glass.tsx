import { refractive } from "@hashintel/refractive"

import { cn } from "@/lib/utils"

type Props = {
  /** Of its corners, in pixels: what it lies in has the same. */
  radius: number
  /** A menu lies over lists of words, which must not be read through it: on a phone, where it often does, it lets less through. */
  frosted?: boolean
  className?: string
}

/**
 * The glass a floating thing is made of, under its words: what passes below bends at its edge. In
 * Chrome; other browsers blur it, and where less transparency is asked for it is solid (`glass`).
 * What it lies in needs a place of its own (`relative isolate`), and can't fade in: glass shows
 * nothing of the page while something above it is see-through.
 */
export const Glass = ({ radius, frosted = false, className }: Props) => (
  <refractive.span
    aria-hidden="true"
    className={cn("pointer-events-none absolute inset-0 -z-1 glass", frosted && "pointer-coarse:[--clear:88%]", className)}
    refraction={{ radius, blur: frosted ? 9 : 5, bezelWidth: Math.min(radius, 22), glassThickness: 220, refractiveIndex: 1.6, specularOpacity: 0.85 }}
  />
)
