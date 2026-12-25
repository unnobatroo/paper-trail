/** Where everything on the wall hangs: the pages side by side, or the promises in groups. In pixels. */

import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy"

import { sentenceBox, type CityPromise } from "@/lib/promises"
import type { Box } from "@/lib/wall/box"

export type Place = {
  /** What is drawn for a promise. */
  mark: Box
  /** What answers to the pointer: more than the mark, which can be a thin line. */
  target: Box
}

export type PageGrid = { height: number; page: (n: number) => Box }

export type Sheet = { pages: number; page_width: number; page_height: number }

/** All pages in rows, as large as they fit the room; on a phone in 11 columns, however tall that gets. */
export function pageGrid(sheet: Sheet, room: { width: number; height: number }, narrow: boolean): PageGrid {
  const ratio = sheet.page_height / sheet.page_width
  const gap = narrow ? 5 : 8
  const widthIn = (columns: number) => (room.width + gap) / columns - gap
  const heightIn = (columns: number) => Math.ceil(sheet.pages / columns) * (widthIn(columns) * ratio + gap) - gap

  let columns = narrow ? 11 : 12
  while (!narrow && columns < 40 && heightIn(columns) > room.height) columns += 1

  const width = widthIn(columns)
  const height = width * ratio
  return {
    height: heightIn(columns),
    page: (n) => ({
      x: ((n - 1) % columns) * (width + gap),
      y: Math.floor((n - 1) / columns) * (height + gap),
      width,
      height,
    }),
  }
}

/** A line of a small page is thinner than this. */
const LEAST_MARK = 2.5
const LEAST_TARGET = 4

/**
 * Each promise where it stands in the strategy: its sentence is marked, and it answers from halfway
 * to the sentence above it to halfway to the one below. One whose sentence isn't known is left out.
 */
export function onPages(promises: CityPromise[], grid: PageGrid): Map<number, Place> {
  const byPage = new Map<number, { id: number; sentence: ReturnType<typeof sentenceBox> }[]>()
  for (const p of promises) {
    if (!p.lines.length) continue
    byPage.set(p.page, [...(byPage.get(p.page) ?? []), { id: p.id, sentence: sentenceBox(p.lines) }])
  }

  const places = new Map<number, Place>()
  for (const [n, sentences] of byPage) {
    const page = grid.page(n)
    sentences.sort((a, b) => a.sentence.y - b.sentence.y)
    const halfway = (i: number) => {
      const above = sentences[i - 1]?.sentence
      const below = sentences[i]?.sentence
      if (!above) return 0
      return below ? (above.y + above.h + below.y) / 2 : 1
    }
    sentences.forEach(({ id, sentence }, i) => {
      const from = halfway(i)
      places.set(id, {
        mark: {
          x: page.x + sentence.x * page.width,
          y: page.y + sentence.y * page.height,
          width: sentence.w * page.width,
          height: Math.max(LEAST_MARK, sentence.h * page.height),
        },
        target: {
          x: page.x,
          y: page.y + from * page.height,
          width: page.width,
          height: Math.max(LEAST_TARGET, (halfway(i + 1) - from) * page.height),
        },
      })
    })
  }
  return places
}

export type Group = { key: string; label: string; ids: number[] }
export type PlacedGroup = Group & Box

/** Room above a group's tiles for its name. */
const HEADING = 34
const TILE = { width: 78, height: 60, ratio: 1.25, gap: 5 }
/** On a phone. */
const SMALL_TILE = { width: 30, height: 22 }

type Node = { group?: Group; children?: Node[] }
type Cell = Box & { group: Group }

/** On a phone each group has rows of its own, however tall that gets: its name needs the width. */
function stacked(groups: Group[], width: number, gap: number): Cell[] {
  const columns = Math.round(width / SMALL_TILE.width)
  let y = 0
  return groups.toSorted((a, b) => b.ids.length - a.ids.length).map((group) => {
    const cell = { group, x: 0, y, width, height: HEADING + Math.ceil(group.ids.length / columns) * SMALL_TILE.height }
    y += cell.height + gap
    return cell
  })
}

/** A group's area follows its size, but never gets so small that its name has no room. */
function treemapped(groups: Group[], room: { width: number; height: number }, gap: number): Cell[] {
  const total = groups.reduce((sum, g) => sum + g.ids.length, 0)
  // where there are few groups a small one becomes one tall column, and needs a larger share
  const leastCount = Math.max(16, (total * 0.4) / groups.length)
  const root = hierarchy<Node>({ children: groups.map((group) => ({ group })) })
    .sum(({ group }) => (group ? Math.max(group.ids.length, leastCount) : 0))
    .sort((a, b) => b.value! - a.value!)
  // every cell keeps its gap on the right and below, so the area grows by one gap to end flush
  return treemap<Node>().tile(treemapSquarify.ratio(1.5)).size([room.width + gap, room.height + gap])(root).leaves()
    .map(({ data, x0, x1, y0, y1 }) => ({ group: data.group!, x: x0, y: y0, width: x1 - x0 - gap, height: y1 - y0 - gap }))
}

/** Each promise as a tile in its group. */
export function inGroups(groups: Group[], room: { width: number; height: number }, narrow: boolean) {
  const gap = narrow ? 14 : 22
  const places = new Map<number, Place>()
  const placed: PlacedGroup[] = []
  if (!groups.length) return { places, groups: placed, height: room.height }

  const cells = narrow ? stacked(groups, room.width, gap) : treemapped(groups, room, gap)
  for (const { group, x: x0, y: y0, width, height: tall } of cells) {
    const count = group.ids.length
    const height = tall - HEADING
    const columns = narrow ? Math.round(width / SMALL_TILE.width) : Math.max(1, Math.min(count, Math.round(Math.sqrt((count * width) / height / TILE.ratio))))
    const tileWidth = Math.min(width / columns, TILE.width)
    const tileHeight = Math.min(height / Math.ceil(count / columns), TILE.height)
    const space = Math.min(TILE.gap, tileWidth * 0.1)

    placed.push({ ...group, x: x0, y: y0, width, height: tall })
    group.ids.forEach((id, i) => {
      const x = x0 + (i % columns) * tileWidth
      const y = y0 + HEADING + Math.floor(i / columns) * tileHeight
      places.set(id, {
        mark: { x, y, width: tileWidth - space, height: tileHeight - space },
        target: { x, y, width: tileWidth, height: tileHeight },
      })
    })
  }
  return { places, groups: placed, height: narrow ? cells.at(-1)!.y + cells.at(-1)!.height : room.height }
}
