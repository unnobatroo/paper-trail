import { DeskThing, ROOMY, useLanded, type DeskProps } from "@/components/desk/desk-thing"
import { Thing } from "@/components/site/thing"
import type { ObjectSpot } from "@/lib/desk"
import { cn } from "@/lib/utils"

/** Something that only lies there. It says nothing a screen reader would miss, and lets a finger through to the page. */
export function DeskObject({ spot, ...thing }: DeskProps & { spot: ObjectSpot }) {
  return (
    <DeskThing {...thing} spot={spot} landed={useLanded(thing.settled)} hidden className={cn("drop-shadow-lying narrow:pointer-events-none", spot.roomy && ROOMY)}>
      <Thing name={spot.name} />
    </DeskThing>
  )
}
