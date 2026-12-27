import type { CSSProperties } from "react"

import { useLoaded } from "@/hooks/use-loaded"
import { THINGS, type ThingName } from "@/lib/things"
import { cn } from "@/lib/utils"

/** A thing from the desk in its real proportions. `--mm`, in the stylesheet, says how large a millimetre is. */
export function Thing({ name, style, className }: { name: ThingName; style?: CSSProperties; className?: string }) {
  const [loaded, img] = useLoaded()
  const { picture, mm, width, height } = THINGS[name]
  // the plant is the largest picture a first visit waits for
  return <img {...img} src={picture} fetchPriority={name === "plant" ? "high" : undefined} alt="" width={width} height={height} draggable={false} style={{ ...style, "--wide": mm } as CSSProperties} className={cn("pointer-events-none h-auto w-[calc(var(--wide)*var(--mm))] max-w-none transition-opacity duration-350", !loaded && "opacity-0", className)} />
}
