/** The pages there are: every promise, one promise, and the review. */
export type View = "overview" | "commitment" | "review"

export const PROMISES = "/promises"
export const REVIEW = "/review"

/** The address of a promise's own page. A row is found by any of its mentions, so it stays valid. */
export const promisePath = (rowId: number | string) => `${PROMISES}/${rowId}`

/** The address of a page that shows no single promise. */
export const viewPath = (view: Exclude<View, "commitment">) => (view === "review" ? REVIEW : PROMISES)

/** What an address into the review names, from the time every page was "/" and a parameter. */
const REVIEW_PARAMS = ["stage", "row", "match", "q"]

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
