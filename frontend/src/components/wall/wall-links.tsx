import { memo, useRef, useState, type KeyboardEvent } from "react"

import { useMeta } from "@/api/hooks"
import { SiteLink } from "@/components/site/site-link"
import { promisePath } from "@/lib/address"
import { inApp } from "@/lib/in-app"
import type { CityPromise } from "@/lib/promises"
import { CONTRACT_CHANGED, resultWording } from "@/lib/results"
import type { Plan } from "@/lib/wall/arrange"
import { directionOf, nearest } from "@/lib/wall/nearest"

type Props = {
  promises: CityPromise[]
  plan: Plan
  onPick: (id: number | null) => void
  onOpen: (id: number) => void
}

/**
 * What a visitor points at, clicks and tabs to: a link over every promise on the wall. Tab goes to
 * one of them, and from there the arrow keys to the next in that direction.
 */
export const WallLinks = memo(function WallLinks({ promises, plan, onPick, onOpen }: Props) {
  const links = useRef(new Map<number, HTMLAnchorElement>())
  const lang = useMeta().data?.language_code
  const [last, setLast] = useState<number>()
  const tabStop = last !== undefined && plan.places.has(last) ? last : promises.find((p) => plan.places.has(p.id))?.id

  const move = (e: KeyboardEvent, from: number) => {
    const direction = directionOf(e.key)
    if (!direction || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
    const targets = new Map([...plan.places].map(([id, place]) => [id, place.target]))
    const next = nearest(targets, from, direction)
    if (next === undefined) return
    e.preventDefault()
    links.current.get(next)?.focus()
  }

  return promises.map((p) => {
    const target = plan.places.get(p.id)?.target
    if (!target) return null
    return (
      <SiteLink
        key={p.id}
        ref={(element) => {
          if (element) links.current.set(p.id, element)
          return () => {
            links.current.delete(p.id)
          }
        }}
        to={promisePath(p.id)}
        lang={lang}
        aria-label={`${p.title}. ${resultWording(p.result).label}, page ${p.page}${p.row.contract_changed ? `. ${CONTRACT_CHANGED}` : ""}`}
        tabIndex={p.id === tabStop ? 0 : -1}
        className="absolute rounded-xs focus-visible:z-2 focus-visible:outline-offset-2"
        style={{ left: target.x, top: target.y, width: target.width, height: target.height }}
        onPointerEnter={(e) => e.pointerType === "mouse" && onPick(p.id)}
        onFocus={(e) => {
          setLast(p.id)
          if (e.target.matches(":focus-visible")) onPick(p.id)
        }}
        onBlur={() => onPick(null)}
        onKeyDown={(e) => move(e, p.id)}
        onClick={inApp(() => onOpen(p.id))}
      />
    )
  })
})
