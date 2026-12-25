import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import { api, unwrap, type Schemas } from "./client"

export type ReaderMessage = Omit<Schemas["ReaderMessageRequest"], "altcha">

/** The API answered, but didn't take the message. */
export class NotSent extends Error {
  readonly status: number
  constructor(status: number) {
    super("the message wasn’t sent")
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
