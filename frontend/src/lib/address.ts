import type { WorkspaceRow } from "@/api/client"
import { bestFirst } from "@/lib/rows"

export const HOME = "/"
export const PROMISES = "/promises"
export const CHANGED = "/what-changed"
export const REVIEW = "/review"
export const HOW = "/how-it-works"
export const ABOUT = "/about"
export const LOGIN = "/login"
export const FEED = "/api/feed.xml"

/** What a move to the list brings along to open the login there, and where it goes on to. */
export type LoginState = { login?: boolean; to?: string }

/** The address of a promise's own page. A row is found by any of its mentions, so it stays valid. */
export const promisePath = (rowId: number | string) => `${PROMISES}/${rowId}`

/** The list of every promise about a topic. */
export const topicPath = (code: string) => `${PROMISES}?${new URLSearchParams({ topic: code })}`

/** The list of every promise with a result. */
export const resultPath = (key: string) => `${PROMISES}?${new URLSearchParams({ record: key })}`

/** Where a promise is worked on: in the stage it is in, with its best match open when there are some to judge. */
export function reviewPath(row: WorkspaceRow): string {
  const params = new URLSearchParams({ stage: row.stage })
  if (row.stage === "review" && row.pending.length) params.set("match", String(bestFirst(row)[0].link.id))
  else params.set("row", String(row.id))
  return `${REVIEW}?${params}`
}

/** What an address into the review names, from the time every page was "/" and a parameter. */
const REVIEW_PARAMS = ["stage", "row", "match", "q"]
const LIST_PARAMS = ["record", "topic", "by", "due", "since"]

/** Whether "/" is meant as it was once: with what to show in its parameters. */
export function isOldAddress(search: string): boolean {
  const params = new URLSearchParams(search)
  return ["view", ...REVIEW_PARAMS, ...LIST_PARAMS].some((k) => params.has(k))
}

/**
 * Where an address from before the pages had paths leads now: "/?view=commitment&row=45" to
 * "/promises/45", "/?stage=review" to "/review?stage=review". Links to them are out in the world.
 */
export function movedAddress(search: string): string {
  const params = new URLSearchParams(search)
  const view = params.get("view")
  params.delete("view")
  let path = PROMISES
  if (view === "commitment") {
    const row = params.get("row")
    params.delete("row")
    if (row) path = promisePath(encodeURIComponent(row))
  } else if (view === "review" || (view !== "overview" && REVIEW_PARAMS.some((k) => params.has(k)))) path = REVIEW
  return params.size ? `${path}?${params}` : path
}
