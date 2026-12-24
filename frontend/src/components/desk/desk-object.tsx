import { DeskThing, useLanded, type DeskProps } from "@/components/desk/desk-thing"
import { useLoaded } from "@/hooks/use-loaded"
import type { ObjectSpot } from "@/lib/desk"
import { cn } from "@/lib/utils"

/** Something that only lies there. It says nothing a screen reader would miss, and leaves when the desk gets tight. */
export function DeskObject({ spot, ...thing }: DeskProps & { spot: ObjectSpot }) {
  const [loaded, picture] = useLoaded()
  const [width, height] = spot.shape
  return (
    <DeskThing {...thing} spot={spot} landed={useLanded(thing.settled)} hidden className="drop-shadow-[0_2px_2px_#0000003d] drop-shadow-[0_14px_12px_#00000042] tight:hidden" style={{ width: spot.width }}>
      <img {...picture} src={spot.picture} alt="" width={width} height={height} draggable={false} className={cn("pointer-events-none block h-auto w-full transition-opacity duration-200", !loaded && "opacity-0")} />
    </DeskThing>
  )
}
