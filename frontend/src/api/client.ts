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

/** Where the name of whoever is logged in is saved. The login itself is a cookie no script can read. */
export const ACCOUNT = "paper-trail.account"
/** Told to the page when the server no longer knows this browser. */
export const LOGGED_OUT = "paper-trail:logged-out"

/** A typed client for the REST API, generated from its OpenAPI schema. */
export const api = createClient<paths>({
  baseUrl: window.location.origin,
  // Look fetch up on each call, not once at import, so tests can stub it.
  fetch: (request) => globalThis.fetch(request),
})

api.use({
  onRequest({ request }) {
    // a cache in between keeps nothing for whoever may decide
    if (readSaved(ACCOUNT)) request.headers.set("x-logged-in", "1")
    return request
  },
  onResponse({ response, schemaPath }) {
    // the login ran out, or the account is gone
    if (response.status === 401 && schemaPath !== "/api/login") window.dispatchEvent(new Event(LOGGED_OUT))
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
