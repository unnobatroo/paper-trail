import { DeskThing, useLanded, type DeskProps } from "@/components/desk/desk-thing"
import type { ObjectSpot } from "@/lib/desk"

/** Something that only lies there. It says nothing a screen reader would miss, and leaves when the desk gets tight. */
export function DeskObject({ spot, ...thing }: DeskProps & { spot: ObjectSpot }) {
  return (
    <DeskThing {...thing} spot={spot} landed={useLanded(thing.settled)} hidden className="drop-shadow-[0_2px_2px_#0000003d] drop-shadow-[0_14px_12px_#00000042] tight:hidden" style={{ width: spot.width }}>
      <img src={spot.picture} alt="" draggable={false} className="pointer-events-none block w-full" />
    </DeskThing>
  )
}
