/** The strategy's pages laid out side by side, and where each promise's quote stands on them. */

import type { Schemas } from "@/api/client"
import { around, type Box } from "@/lib/surface/box"

/** The unit everything on the surface is measured in: a page is this wide. */
export const PAGE_WIDTH = 100
const GAP = 9
/** A quote of one short line would be too thin to see or hit. */
const LEAST_MARK_HEIGHT = 1.3

export type PageGrid = {
  width: number
  height: number
  pages: number
  /** Where a page lies, counted from 1 as the strategy does. */
  page: (n: number) => Box
}

type Sheet = Pick<Schemas["StrategyMap"], "pages" | "page_width" | "page_height">

/** All pages in rows of `columns`, each as tall as the strategy's own pages are for their width. */
export function pageGrid({ pages, page_width, page_height }: Sheet, columns: number): PageGrid {
  const pageHeight = (PAGE_WIDTH * page_height) / page_width
  const rows = Math.ceil(pages / columns)
  return {
    width: columns * (PAGE_WIDTH + GAP) - GAP,
    height: rows * (pageHeight + GAP) - GAP,
    pages,
    page: (n) => ({
      x: ((n - 1) % columns) * (PAGE_WIDTH + GAP),
      y: Math.floor((n - 1) / columns) * (pageHeight + GAP),
      width: PAGE_WIDTH,
      height: pageHeight,
    }),
  }
}

/** The lines of a quote on the surface; the API gives them as shares of their page. */
export function quoteLines(grid: PageGrid, mark: Schemas["QuoteMark"]): Box[] {
  const page = grid.page(mark.page)
  return mark.boxes.map((b) => ({
    x: page.x + b.x * page.width,
    y: page.y + b.y * page.height,
    width: b.w * page.width,
    height: b.h * page.height,
  }))
}

/** The one box a reader can point at for a quote: around all its lines. */
export function quoteBox(grid: PageGrid, mark: Schemas["QuoteMark"]): Box {
  const box = around(quoteLines(grid, mark))
  return { ...box, height: Math.max(box.height, LEAST_MARK_HEIGHT) }
}
