import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { api, errorMessage, unwrap, type Schemas } from "./client"
import { refreshRecord } from "./hooks"

export type ReaderMessage = Omit<Schemas["ReaderMessageRequest"], "altcha">

/** The API answered, but didn't take it. */
export class NotSent extends Error {
  readonly status: number
  constructor(status: number, why = "the message wasn’t sent") {
    super(why)
    this.status = status
  }
}

/** Send what a reader wrote. A new spam check each time, so waiting over the form costs nothing. */
export async function sendReaderMessage(message: ReaderMessage): Promise<void> {
  const [{ solve }, challenge] = await Promise.all([import("@/lib/spam-check"), api.GET("/api/reader-messages/challenge")])
  if (!challenge.data) throw new NotSent(challenge.response.status)
  const { response } = await api.POST("/api/reader-messages", { body: { ...message, altcha: await solve(challenge.data as unknown as Parameters<typeof solve>[0]) } })
  if (!response.ok) throw new NotSent(response.status)
}

const WAITING = ["reader-messages"]

/** What readers sent, the newest first. Only the review key opens it. */
export const useReaderMessages = (reviewKey: string) =>
  useQuery({
    // another key asks again, and without one nothing stays on the screen
    queryKey: [...WAITING, reviewKey],
    queryFn: async () => {
      const { data, error, response } = await api.GET("/api/reader-messages")
      if (!data) throw new NotSent(response.status, errorMessage(error))
      return data
    },
    enabled: reviewKey !== "",
    retry: false,
  })

const dealing = (id: number) => ["reader-message", id]
const adding = (id: number) => [...dealing(id), "add"]

/** What is being done with a message, also while the reviewer looked at another one in between. */
export const useDealing = (id: number) => ({
  busy: useIsMutating({ mutationKey: dealing(id) }) > 0,
  adding: useIsMutating({ mutationKey: adding(id) }) > 0,
})

export function useDeleteReaderMessage(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: dealing(id),
    mutationFn: async () => unwrap(await api.DELETE("/api/reader-messages/{message_id}", { params: { path: { message_id: id } } })),
    onSettled: () => qc.invalidateQueries({ queryKey: WAITING }),
  })
}

/** The page behind a message's link, read when `refetch` asks for it and kept while the reviewer looks at other messages. Nothing is saved. */
export const useReadLink = (id: number) =>
  useQuery({
    queryKey: ["reader-link", id],
    queryFn: async () => {
      const { data, error, response } = await api.POST("/api/reader-messages/{message_id}/read", { params: { path: { message_id: id } } })
      if (!data) throw new NotSent(response.status, errorMessage(error))
      return data
    },
    enabled: false,
    retry: false,
  })

/** Put the page on the record as a source of the promise, which deals with the message. */
export function useAddLink(id: number) {
  const qc = useQueryClient()
  return useMutation({
    mutationKey: adding(id),
    mutationFn: async (body: Schemas["AddReaderLinkRequest"]) => {
      const { error, response } = await api.POST("/api/reader-messages/{message_id}/add", { params: { path: { message_id: id } }, body })
      if (!response.ok) throw new NotSent(response.status, errorMessage(error))
    },
    onError: () => {}, // said beside the button
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: WAITING })
      refreshRecord(qc)
    },
  })
}
