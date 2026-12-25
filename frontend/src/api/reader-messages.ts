import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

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
    queryFn: async () => unwrap(await api.GET("/api/reader-messages")),
    enabled: reviewKey !== "",
    retry: false,
  })

export function useDeleteReaderMessage() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => unwrap(await api.DELETE("/api/reader-messages/{message_id}", { params: { path: { message_id: id } } })),
    onSettled: () => qc.invalidateQueries({ queryKey: WAITING }),
  })
}

/** Fetch the page behind a message's link. Nothing is saved. */
export const useReadLink = () =>
  useMutation({
    mutationFn: async (id: number) => unwrap(await api.POST("/api/reader-messages/{message_id}/read", { params: { path: { message_id: id } } })),
    onError: () => {}, // said beside the link
  })

/** Put the page on the record as a source of the promise, which deals with the message. */
export function useAddLink() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...body }: Schemas["AddReaderLinkRequest"] & { id: number }) => {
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
