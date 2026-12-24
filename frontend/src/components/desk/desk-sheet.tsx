import { useRef, type CSSProperties } from "react"

import clip from "@/assets/objects/clip.webp"
import { SourceText } from "@/components/bilingual"
import { DeskThing, useLanded, type DeskProps } from "@/components/desk/desk-thing"
import { ContractNote } from "@/components/evidence-bits"
import { Paper } from "@/components/paper/paper"
import { promisePath } from "@/lib/address"
import type { SheetSpot } from "@/lib/desk"
import { inApp } from "@/lib/in-app"
import { sentenceBox, type CityPromise } from "@/lib/promises"
import { CONTRACT_CHANGED, resultWording } from "@/lib/results"
import { useGo } from "@/lib/site-navigation"
import { cn } from "@/lib/utils"

type Props = DeskProps & { promise: CityPromise; spot: SheetSpot }

/** A clipping is a window onto the page, cut around the sentence. */
const CLIPPING = { shape: 0.46, left: 16, top: 30 }

function clippingStyle(promise: CityPromise, spot: SheetSpot) {
  const { x, y } = sentenceBox(promise.lines)
  return { "--page": `${spot.cutFrom}px`, "--left": x, "--top": y, "--shape": CLIPPING.shape, "--margin-left": `${CLIPPING.left}px`, "--margin-top": `${CLIPPING.top}px` }
}

/** A page of the strategy on the desk, or only a clipping of it, with a promise marked. */
export function DeskSheet({ promise, spot, ...thing }: Props) {
  const go = useGo()
  const page = useRef<HTMLSpanElement>(null)
  const landed = useLanded(thing.settled)
  const lifted = thing.over === "this"
  const clipping = spot.cutFrom !== undefined
  return (
    <DeskThing
      {...thing}
      spot={spot}
      landed={landed}
      className={cn("w-(--w) narrow:w-(--phone-w)", !spot.phone && "narrow:hidden")}
      style={{ "--w": `${spot.width}px`, "--phone-w": `${spot.phone?.width ?? spot.width}px`, ...(clipping && clippingStyle(promise, spot)) } as CSSProperties}
    >
      <span className={cn("light block", clipping && "relative paper aspect-[1/var(--shape)] overflow-clip")}>
        <span
          ref={page}
          // a clipping shows too little of the page for it to come back to
          data-home={clipping ? undefined : promise.id}
          data-tilt={spot.tilt}
          className={cn("block page-shape", clipping
            ? "absolute top-[calc(var(--top)*var(--page)*var(--page-tall)*-1+var(--margin-top))] left-[calc(var(--left)*var(--page)*-1+var(--margin-left))] w-(--page) bg-white"
            : "relative w-full paper")}
        >
          <Paper promise={promise} large stroke={{ drawn: landed || lifted, delay: lifted ? 0.06 : thing.order * 0.16, duration: 0.5 }} />
        </span>
        <a
          href={promisePath(promise.id)}
          onClick={inApp(() => go(promisePath(promise.id), { lifted: page.current?.getBoundingClientRect() }))}
          draggable={false} aria-label={`${promise.title}, page ${promise.page}${promise.row.contract_changed ? `. ${CONTRACT_CHANGED}` : ""}`} className="absolute inset-0 rounded-[3px]"
        />
      </span>
      {spot.clipped && <img src={clip} alt="" draggable={false} className="pointer-events-none absolute -top-8.5 left-1/2 z-3 w-15.5 -translate-x-1/2 -rotate-27 drop-shadow-[0_3px_3px_#0004] dark:brightness-150 narrow:w-12.5" />}
      <div aria-hidden="true" className="pointer-events-none absolute top-[calc(100%+0.5625rem)] left-1/2 w-max max-w-47.5 -translate-x-1/2 text-center text-[0.7812rem] leading-[1.3] font-[550] text-muted-foreground narrow:hidden">
        {lifted ? (
          <>
            <SourceText>{promise.title}</SourceText>
            <small className="block text-xs font-medium">{resultWording(promise.result).label}</small>
            {promise.row.contract_changed && <ContractNote className="text-left text-xs" />}
          </>
        ) : `page ${promise.page}`}
      </div>
    </DeskThing>
  )
}
