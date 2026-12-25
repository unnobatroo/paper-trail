import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { useEffect, useRef } from "react"

import { api, unwrap, type Schemas, type WorkspaceOut } from "./client"

/** The mutation key of confirming or rejecting a single source mention, wherever it is started. */
export const MENTION_DECISION = ["mention-decision"] as const

/** The mutation key of anything that starts a background job, so the job can be followed to its end. */
export const START_JOB = ["start-job"] as const

/** The mutation key of judging a single match, wherever it is started. */
export const MATCH_DECISION = ["match-decision"] as const

export type Filters = { stage: string; type: string; q: string; headings: boolean }

export const useMeta = () =>
  useQuery({
    queryKey: ["meta"],
    queryFn: async () => unwrap(await api.GET("/api/meta")),
    staleTime: Infinity,
  })

export const useWorkspace = (f: Filters, staleTime?: number) =>
  useQuery({
    queryKey: ["workspace", f],
    queryFn: async () =>
      unwrap(await api.GET("/api/workspace", { params: { query: { stage: f.stage, type: f.type, q: f.q, headings: f.headings } } })),
    // while a search is typed the list stays; another stage's rows would be shown as this one's,
    // so only what holds for every stage is kept: the counts and the documents
    placeholderData: (last: WorkspaceOut | undefined, query) =>
      last && (query?.queryKey[1] as Filters | undefined)?.stage !== f.stage ? { ...last, rows: [] } : last,
    staleTime,
  })

/** A document's pages as one picture, and where its promises stand on them. It never changes. */
export const useStrategyMap = (documentId: number | undefined) =>
  useQuery({
    queryKey: ["map", documentId],
    queryFn: async () => {
      const map = unwrap(await api.GET("/api/documents/{document_id}/map", { params: { path: { document_id: documentId! } } }))
      return { ...map, document_id: documentId! }
    },
    enabled: documentId !== undefined,
    staleTime: Infinity,
    // the site does without one: a server that couldn't make it isn't asked at every return to the tab
    retry: false,
    refetchOnWindowFocus: false,
  })

/** Where a candidate's quote sits on its source page. The page never changes, so it is fetched once. */
export const highlightQuery = (candidateId: number) =>
  queryOptions({
    queryKey: ["highlight", candidateId],
    queryFn: async () =>
      unwrap(await api.GET("/api/candidates/{candidate_id}/highlight", { params: { path: { candidate_id: candidateId } } })),
    staleTime: Infinity,
    retry: false,
  })

export const useCandidateHighlight = (candidateId: number) => useQuery(highlightQuery(candidateId))

/**
 * Fetch what the desk shows next while the reviewer reads this one: the matches' details, the
 * mentions' highlights and their page pictures, decoded, so moving on shows them at once.
 */
export function usePrefetchDesk(candidateIds: number[], linkIds: number[] = []) {
  const queryClient = useQueryClient()
  const key = candidateIds.join(",")
  const links = linkIds.join(",")
  useEffect(() => {
    for (const id of links ? links.split(",").map(Number) : []) void queryClient.prefetchQuery(linkQuery(id))
  }, [links, queryClient])
  // held on to, or the browser may drop a picture before it is shown
  const pictures = useRef<HTMLImageElement[]>([])
  useEffect(() => {
    for (const id of key ? key.split(",").map(Number) : [])
      queryClient
        .fetchQuery(highlightQuery(id))
        .then((h) => {
          const picture = new Image()
          picture.src = h.image_url
          pictures.current = [...pictures.current.slice(-3), picture]
          return picture.decode?.()
        })
        .catch(() => {}) // a page that can't be drawn falls back when it is opened
  }, [key, queryClient])
}

const linkQuery = (linkId: number) =>
  queryOptions({
    queryKey: ["link", linkId],
    queryFn: async () => unwrap(await api.GET("/api/links/{link_id}", { params: { path: { link_id: linkId } } })),
  })

export const useLinkDetail = (linkId: number) => useQuery(linkQuery(linkId))

export const useAvailableDocuments = (enabled: boolean) =>
  useQuery({
    queryKey: ["documents", "available"],
    queryFn: async () => unwrap(await api.GET("/api/documents/available")),
    enabled,
  })

/** Jobs of one kind that are queued or running; polled so a reload finds work in flight. */
export const useActiveJobs = (kind: "ingest" | "find_evidence") => {
  const meta = useMeta().data
  return useQuery({
    queryKey: ["jobs", kind],
    queryFn: async () => unwrap(await api.GET("/api/jobs", { params: { query: { kind } } })),
    refetchInterval: 2000,
    // nothing runs there, and a reviewer's requests all reach the server
    enabled: !!meta && !meta.sources_only,
  })
}

/** As many changes as the page shows; the feed has them all. */
export const LATEST_CHANGES = 200

/** What changed on the public record, on every promise, the newest first. */
export const useChanges = () =>
  useQuery({
    queryKey: ["changes"],
    queryFn: async () => unwrap(await api.GET("/api/changes", { params: { query: { limit: LATEST_CHANGES } } })),
  })

/** The same, on one promise. */
export const usePromiseChanges = (promiseId: number) =>
  useQuery({
    queryKey: ["changes", promiseId],
    queryFn: async () => unwrap(await api.GET("/api/promises/{promise_id}/changes", { params: { path: { promise_id: promiseId } } })),
  })

/** Fetch again what a decision changes. */
export function refreshRecord(qc: QueryClient) {
  for (const key of ["workspace", "link", "changes"]) void qc.invalidateQueries({ queryKey: [key] })
}

/** Every review action, each refreshing the workspace when it succeeds. */
export function useReviewActions() {
  const qc = useQueryClient()
  const refresh = () => refreshRecord(qc)
  const useAction = <V, R>(fn: (v: V) => Promise<R>, mutationKey?: readonly unknown[]) =>
    useMutation({ mutationFn: fn, mutationKey, onSuccess: refresh })

  return {
    accept: useAction(
      async (v: { id: number; kind?: Schemas["CandidateType"]; title?: string; parentId?: number }) =>
        unwrap(
          await api.POST("/api/candidates/{candidate_id}/accept", {
            params: { path: { candidate_id: v.id } },
            body: { kind: v.kind ?? null, title: v.title ?? null, parent_id: v.parentId ?? null },
          }),
        ),
      MENTION_DECISION,
    ),
    reject: useAction(
      async (id: number) =>
        unwrap(await api.POST("/api/candidates/{candidate_id}/reject", { params: { path: { candidate_id: id } } })),
      MENTION_DECISION,
    ),
    bulkCandidates: useAction(async (v: { accept: number[]; reject: number[] }) =>
      unwrap(await api.POST("/api/candidates/bulk", { body: { ...v, reject_rest: false } })),
    ),
    decideLink: useAction(
      async (v: { id: number; decision: "accept" | "reject"; relationship?: Schemas["RelationshipType"]; reason?: string }) =>
        unwrap(
          await api.POST("/api/links/{link_id}/decide", {
            params: { path: { link_id: v.id } },
            body: { decision: v.decision, relationship: v.relationship ?? null, reason: v.reason ?? null },
          }),
        ),
      MATCH_DECISION,
    ),
    bulkLinks: useAction(async (v: { accept: number[]; reject: number[] }) =>
      unwrap(await api.POST("/api/links/bulk", { body: { ...v, relationships: {} } })),
    ),
    setDone: useAction(async (v: { id: number; done: boolean; reason?: string }) =>
      unwrap(
        await api.POST("/api/promises/{promise_id}/done", {
          params: { path: { promise_id: v.id } },
          body: { done: v.done, reason: v.reason ?? null },
        }),
      ),
    ),
    setJurisdiction: useAction(async (v: { id: number; jurisdiction: string }) =>
      unwrap(
        await api.POST("/api/commitments/{commitment_id}/jurisdiction", {
          params: { path: { commitment_id: v.id } },
          body: { jurisdiction: v.jurisdiction },
        }),
      ),
    ),
    findEvidence: useAction(async (commitmentId: number) =>
      unwrap(
        await api.POST("/api/commitments/{commitment_id}/find-evidence", {
          params: { path: { commitment_id: commitmentId } },
        }),
      ),
      START_JOB,
    ),
    ingest: useAction(
      async (v: { name: string; title: string; publisher: string; url: string }) =>
        unwrap(await api.POST("/api/documents/ingest", { body: v })),
      START_JOB,
    ),
  }
}
