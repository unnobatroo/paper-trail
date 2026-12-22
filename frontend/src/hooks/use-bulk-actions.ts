import { useState } from "react"
import { toast } from "sonner"

import type { WorkspaceRow } from "@/api/client"
import { useReviewActions } from "@/api/hooks"
import type { Question } from "@/components/dialogs/confirm-dialog"
import type { Stage } from "@/lib/labels"
import { verified } from "@/lib/rows"

/**
 * The rows ticked in the list, and deciding on all of them at once. Every bulk decision is a
 * question first (for the ConfirmDialog), because it can't be undone. This lives with the page and
 * not in the bar: the bar goes away with its stage, and an answer still on its way would be lost.
 */
export function useBulkActions(rows: WorkspaceRow[]) {
  const { bulkCandidates, bulkLinks } = useReviewActions()
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [question, setQuestion] = useState<Question | null>(null)

  const clear = () => setSelected(new Set())
  const selectMany = (ids: number[], on: boolean) =>
    setSelected((s) => {
      const next = new Set(s)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })

  // what can be done depends on the stage each ticked row is in
  const picked = rows.filter((r) => selected.has(r.id))
  const byStage = (s: Stage) => picked.filter((r) => r.stage === s)
  const toConfirm = byStage("confirm")
  const toSearch = byStage("search")
  const mentions = toConfirm.flatMap((r) => r.group.filter((c) => c.review_status === "unreviewed"))
  const matchIds = byStage("review").flatMap((r) => r.pending.map((lv) => lv.link.id!))
  const searchIds = toSearch.flatMap((r) => r.commitments.map((m) => m.id!))

  const askMentions = (decision: "accept" | "reject") => {
    const accept = decision === "accept"
    // one unverified quote would make the API turn down the whole batch, so those stay behind
    const ids = mentions.filter((c) => !accept || verified(c)).map((c) => c.id!)
    const n = ids.length
    const unfound = mentions.filter((c) => !verified(c)).length
    if (!n) {
      toast.error("None of these can be confirmed: their quotes weren't found on their pages.")
      return
    }
    const named = `${n} source ${n === 1 ? "mention" : "mentions"}`
    setQuestion({
      title: accept ? `Confirm ${named}?` : `Reject ${named}?`,
      body: [
        accept ? "Each becomes a commitment, with the type and title suggested for it." : "They leave the list and are not searched for evidence.",
        unfound > 0 && (accept
          ? `${unfound} more ${unfound === 1 ? "is" : "are"} left out: the quote wasn't found on its page.`
          : `${unfound} of them ${unfound === 1 ? "has" : "have"} a quote that wasn't found on its page.`),
        "This can't be undone here.",
      ].filter(Boolean).join(" "),
      action: accept ? `Confirm ${n}` : `Reject ${n}`,
      reject: !accept,
      onConfirm: () =>
        bulkCandidates.mutate(accept ? { accept: ids, reject: [] } : { accept: [], reject: ids }, {
          onSuccess: () => {
            toast.success(`${named} ${accept ? "confirmed" : "rejected"}.`)
            clear()
          },
        }),
    })
  }

  const askMatches = (decision: "accept" | "reject") => {
    const accept = decision === "accept"
    const n = matchIds.length
    const matches = `${n} ${n === 1 ? "match" : "matches"}`
    setQuestion({
      title: accept ? `Confirm ${matches}?` : `Reject ${matches}?`,
      body: `${accept ? "Each counts as evidence, with the relationship suggested for it." : "They won't count as evidence."} This can't be undone here.`,
      action: accept ? `Confirm ${n}` : `Reject ${n}`,
      reject: !accept,
      onConfirm: () =>
        bulkLinks.mutate(accept ? { accept: matchIds, reject: [] } : { accept: [], reject: matchIds }, {
          onSuccess: () => {
            toast.success(`${matches} ${accept ? "confirmed" : "rejected"}.`)
            clear()
          },
        }),
    })
  }

  return {
    selected, selectMany, clear,
    mentions, matchIds, searchIds, confirmRows: toConfirm.length, searchRows: toSearch.length,
    askMentions, askMatches, question, closeQuestion: () => setQuestion(null),
  }
}
