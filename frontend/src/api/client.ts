import createClient from "openapi-fetch"

import { readSaved } from "@/lib/storage"

import type { components, paths } from "./schema"

export type Schemas = components["schemas"]
export type WorkspaceRow = Schemas["WorkspaceRow"]
export type WorkspaceOut = Schemas["WorkspaceOut"]
export type Candidate = Schemas["CandidateView"]
export type Commitment = Schemas["Commitment"]
export type LinkView = Schemas["LinkView"]
export type TrailRow = Schemas["TrailRow"]
export type Job = Schemas["JobOut"]

export const REVIEW_KEY = "paper-trail.review-key"

/** A typed client for the REST API, generated from its OpenAPI schema. */
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  // Look fetch up on each call, not once at import, so tests can stub it.
  fetch: (request) => globalThis.fetch(request),
})

// Writes need the shared review key when the deployment sets one.
api.use({
  onRequest({ request }) {
    const key = readSaved(REVIEW_KEY)
    // a key that is only being tried comes with the request
    if (key && !request.headers.has("x-review-key")) request.headers.set("x-review-key", key)
    return request
  },
})

/** Turn an API error body into a readable message. */
export function errorMessage(error: unknown): string {
  const detail = (error as { detail?: unknown } | undefined)?.detail
  if (typeof detail === "string") return detail
  if (Array.isArray(detail)) return detail.map((d) => d?.msg ?? String(d)).join("; ")
  return "Something went wrong"
}

/** Unwrap an openapi-fetch result: return the data or throw the API's message. */
export function unwrap<T>(result: { data?: T; error?: unknown }): T {
  if (result.error !== undefined || result.data === undefined) throw new Error(errorMessage(result.error))
  return result.data
}

/** What is wrong with a review key, asked before it is saved. Nothing when it works. */
export async function checkReviewKey(key: string): Promise<string | undefined> {
  // the dots Vercel shows in place of a secret, for one, can't even be sent
  if (!/^[ -~]+$/.test(key)) return "That isn’t the key itself. Copy it again."
  try {
    const { response } = await api.POST("/api/review-key/check", { headers: { "x-review-key": key } })
    if (response.ok) return undefined
    return response.status === 403 ? "That’s not the right key." : "Couldn’t check the key. Try again."
  } catch {
    return "Couldn’t check the key. Try again."
  }
}
