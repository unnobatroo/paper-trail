/** The same promises in another order: by topic, by deadline, by result. */

import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy"

import type { WorkspaceRow } from "@/api/client"
import { NO_TOPIC, VERDICTS, verdictOf, type Topic } from "@/lib/overview"
import type { Box } from "@/lib/surface/box"

/** What the marks can be arranged by. "pages" is where they stand in the strategy. */
export const LAYERS = ["pages", "topics", "deadlines", "results"] as const
export type Layer = (typeof LAYERS)[number]

/** The layer an address names; anyone can type anything there. */
export const layerOf = (value: string | null): Layer => LAYERS.find((l) => l === value) ?? "pages"

export type Group = {
  /** As the list's filters write it in the address: a topic's code, "2030", "gap". */
  key: string
  label: string
  /** The rows in it, in the order they are laid out. */
  ids: number[]
}

type Kind = Pick<Group, "key" | "label">

/** The key of the group a row belongs to. */
const KEY_OF: Record<Exclude<Layer, "pages">, (row: WorkspaceRow) => string> = {
  topics: (row) => row.topic ?? NO_TOPIC.code,
  deadlines: (row) => String(row.deadline_year ?? "none"),
  results: (row) => verdictOf(row) ?? "",
}

function kinds(layer: Exclude<Layer, "pages">, rows: WorkspaceRow[], topics: Topic[]): Kind[] {
  if (layer === "topics") return [...topics, NO_TOPIC].map((t) => ({ key: t.code, label: t.label }))
  if (layer === "results") return VERDICTS
  const years = [...new Set(rows.flatMap((r) => r.deadline_year ?? []))].sort((a, b) => a - b)
  return [...years.map((y) => ({ key: String(y), label: `By ${y}` })), { key: "none", label: "No deadline" }]
}

/** The promises in their groups, without the empty ones. In a group, those with the same result stand together. */
export function groupRows(rows: WorkspaceRow[], layer: Exclude<Layer, "pages">, topics: Topic[]): Group[] {
  const settledFirst = VERDICTS.flatMap((v) => rows.filter((r) => verdictOf(r) === v.key))
  return kinds(layer, rows, topics)
    .map(({ key, label }) => ({ key, label, ids: settledFirst.filter((r) => KEY_OF[layer](r) === key).map((r) => r.id) }))
    .filter((group) => group.ids.length > 0)
}

type Spacing = {
  /** Room above a group's tiles for its name. */
  heading: number
  /** Between groups. */
  gap: number
  /** A group gets at least the room of this many promises, so its name fits. */
  leastCount: number
}

export type PlacedGroup = Group & { box: Box }

/** Wider than tall, so a title fits. */
const TILE_RATIO = 1.2
/** How much larger than in the largest group a tile may get: a group of one is not a poster. */
const LARGEST_TILE = 1.25
/** The share of a tile left empty towards the next one. */
const TILE_GAP = 0.08

/**
 * Groups as a treemap that fills the area, larger the more promises they hold, and each promise
 * as a tile in its group.
 */
export function placeGroups(groups: Group[], area: Pick<Box, "width" | "height">, { heading, gap, leastCount }: Spacing) {
  const placed: PlacedGroup[] = []
  const tiles = new Map<number, Box>()
  if (!groups.length) return { groups: placed, tiles }

  type Node = { group?: Group; children?: Node[] }
  const root = hierarchy<Node>({ children: groups.map((group) => ({ group })) })
    .sum(({ group }) => (group ? Math.max(group.ids.length, leastCount) : 0))
    .sort((a, b) => b.value! - a.value!)
  // every cell keeps its gap on the right and below, so the area grows by one gap to end flush
  const cells = treemap<Node>().tile(treemapSquarify.ratio(1.5)).size([area.width + gap, area.height + gap])(root).leaves()

  const largest = cells[0]
  const typical = Math.sqrt(((largest.x1 - largest.x0) * (largest.y1 - largest.y0)) / largest.data.group!.ids.length)
  const most = typical * LARGEST_TILE

  for (const cell of cells) {
    const group = cell.data.group!
    const count = group.ids.length
    const box = { x: cell.x0, y: cell.y0, width: cell.x1 - cell.x0 - gap, height: cell.y1 - cell.y0 - gap }
    const room = box.height - heading
    const columns = Math.min(count, Math.max(1, Math.round(Math.sqrt((count * box.width) / room / TILE_RATIO))))
    const width = Math.min(most * TILE_RATIO, box.width / columns)
    const height = Math.min(most, room / Math.ceil(count / columns))
    const space = Math.min(width, height) * TILE_GAP
    placed.push({ ...group, box })
    group.ids.forEach((id, i) =>
      tiles.set(id, {
        x: box.x + (i % columns) * width,
        y: box.y + heading + Math.floor(i / columns) * height,
        width: width - space,
        height: height - space,
      }),
    )
  }
  return { groups: placed, tiles }
}
