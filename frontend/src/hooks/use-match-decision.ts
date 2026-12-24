import { useCallback } from "react"
import { useIsMutating, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Schemas } from "@/api/client"
import { MATCH_DECISION, useReviewActions } from "@/api/hooks"

/**
 * Confirm a match with the relationship the reviewer chose, or reject it. Like a mention, one
 * decision at a time across the app, checked at the moment of the call.
 */
export function useMatchDecision() {
  const queryClient = useQueryClient()
  const { decideLink } = useReviewActions()
  const pending = useIsMutating({ mutationKey: MATCH_DECISION }) > 0
  const decideMatch = decideLink.mutateAsync

  const decide = useCallback(
    (id: number, decision: "accept" | "reject", relationship: Schemas["RelationshipType"], onDone?: () => void) => {
      if (queryClient.isMutating({ mutationKey: MATCH_DECISION }) > 0) return
      decideMatch(
        { id, decision, relationship: decision === "accept" ? relationship : undefined },
      ).then(
        // not a callback of mutate: those are dropped when the reviewer moves on before the answer
        () => {
          toast.success(decision === "accept" ? "Match confirmed." : "Match rejected.")
          onDone?.()
        },
        () => {}, // every failed change is reported in one place
      )
    },
    [queryClient, decideMatch],
  )

  return { decide, pending }
}
