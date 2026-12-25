/** The ways the plan can hang on the wall. */

import { NO_TOPIC, type Topic } from "@/lib/filters"
import type { CityPromise } from "@/lib/promises"
import { RESULTS } from "@/lib/results"
import type { Box } from "@/lib/wall/box"
import { inGroups, onPages, pageGrid, type Group, type Place, type PlacedGroup, type Sheet } from "@/lib/wall/layout"

export type Arrangement = "pages" | "topics" | "results"

/** Everything on the wall and where it hangs. */
export type Plan = {
  arrangement: Arrangement
  height: number
  /** The promises that have a place, by their id. */
  places: Map<number, Place>
  groups: PlacedGroup[]
  /** Where a page of the strategy hangs; missing when it has no map. */
  page?: (n: number) => Box
}

/** Below this the wall is a phone's: smaller pages, larger tiles. In pixels. */
export const NARROW = 760
/** A wall without pages to measure it by. */
const HEIGHT = 640
const LEAST_HEIGHT = 420

function groupsOf(promises: CityPromise[], arrangement: "topics" | "results", topics: Topic[]): Group[] {
  const kinds = arrangement === "topics" ? [...topics, NO_TOPIC].map((t) => ({ key: t.code, label: t.label })) : RESULTS
  const keyOf = (p: CityPromise) => (arrangement === "topics" ? p.topic : p.result)
  return kinds
    .map(({ key, label }) => ({ key, label, ids: promises.filter((p) => keyOf(p) === key).map((p) => p.id) }))
    .filter((group) => group.ids.length > 0)
}

type Wall = { promises: CityPromise[]; topics: Topic[]; map?: Sheet; room: { width: number; height: number } }

export function arrange(arrangement: Arrangement, { promises, topics, map, room }: Wall): Plan {
  const narrow = room.width < NARROW
  const grid = map && pageGrid(map, { ...room, height: Math.max(LEAST_HEIGHT, room.height) }, narrow)
  const height = Math.max(LEAST_HEIGHT, grid?.height ?? HEIGHT)
  if (arrangement === "pages")
    return { arrangement, height, page: grid?.page, places: grid ? onPages(promises, grid) : new Map(), groups: [] }
  return { arrangement, page: grid?.page, ...inGroups(groupsOf(promises, arrangement, topics), { width: room.width, height }, narrow) }
}
