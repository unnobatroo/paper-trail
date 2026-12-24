/** Pictures of the strategy's pages: small ones from the map, which holds them all, and one large one per page. */

import type { CSSProperties } from "react"

import type { StrategyMap } from "@/lib/promises"

/** The large picture of one page. */
export const pageImage = (documentId: number, page: number) => `/api/documents/${documentId}/pages/${page}/image`

const share = (index: number, count: number) => (count > 1 ? (index / (count - 1)) * 100 : 0)

/** A page's cell of the map as the background of an element shaped like the page. */
export function smallPage(map: StrategyMap, page: number): CSSProperties {
  const rows = Math.ceil(map.pages / map.columns)
  const column = (page - 1) % map.columns
  const row = Math.floor((page - 1) / map.columns)
  return {
    backgroundImage: `url(${map.image_url})`,
    backgroundSize: `${map.columns * 100}% ${rows * 100}%`,
    backgroundPosition: `${share(column, map.columns)}% ${share(row, rows)}%`,
  }
}
