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
  const decideMatch = decideLink.mutate

  const decide = useCallback(
    (id: number, decision: "accept" | "reject", relationship: Schemas["RelationshipType"], onDone?: () => void) => {
      if (queryClient.isMutating({ mutationKey: MATCH_DECISION }) > 0) return
      decideMatch(
        { id, decision, relationship: decision === "accept" ? relationship : undefined },
        {
          onSuccess: () => {
            toast.success(decision === "accept" ? "Match confirmed." : "Match rejected.")
            onDone?.()
          },
        },
      )
    },
    [queryClient, decideMatch],
  )

  return { decide, pending }
}
