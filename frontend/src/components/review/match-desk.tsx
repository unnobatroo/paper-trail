import { useState } from "react"
import { Building2Icon, CheckIcon, XIcon } from "lucide-react"

import { useLinkDetail, useMeta } from "@/api/hooks"
import { Chip } from "@/components/chip"
import { ActionCard, Key } from "@/components/review/action-card"
import { Desk } from "@/components/review/desk"
import { PromiseHalf } from "@/components/review/promise-half"
import { RelationshipChoice, RelationshipHelp } from "@/components/review/relationship-choice"
import { SourceHalf } from "@/components/review/source-half"
import { InfoTip } from "@/components/tips"
import { Button } from "@/components/ui/button"
import { useMatchDecision } from "@/hooks/use-match-decision"
import { useShortcut } from "@/hooks/use-shortcut"
import { ANSWERS } from "@/lib/answers"
import { useCanReview } from "@/lib/can-review"
import { RELATIONSHIPS, type Relationship } from "@/lib/labels"
import { bestFirst, mentionOf, rowQuote, type ReviewItem } from "@/lib/rows"
import { REJECTED, answered, type VerdictStamp } from "@/lib/verdict-stamp"

type Props = {
  item: ReviewItem
  documents: Record<string, string>
  onOpenMatch: (linkId: number) => void
  /** Called once the match is decided, so the next one can take its place. */
  onDecided: (stamp: VerdictStamp) => void
}

/**
 * One match, judged by comparison: what the strategy promised beside what the source says, then
 * how the two relate. c confirms, r rejects, 1 to 5 pick the relationship.
 */
export function MatchDesk({ item, documents, onOpenMatch, onDecided }: Props) {
  const detail = useLinkDetail(item.match.link.id!)
  const view = detail.data ?? item.match
  const { link, evidence } = view
  // the quote comes with the detail; nobody should judge a match before it is there
  const waiting = detail.isPending && !(evidence?.status_excerpt || evidence?.snippet)
  const canReview = useCanReview()
  const meta = useMeta()
  const { decide, pending } = useMatchDecision()
  const [picked, setPicked] = useState<Relationship>()
  // decided before, it can be looked at again and corrected
  const relationship = picked ?? link.relationship ?? link.suggested_relationship

  const mention = mentionOf(item)
  const pdfUrl = documents[String(mention.document_id)]
  const ownerCode = item.row.commitments.find((c) => c.id === link.commitment_id)?.asset_owner_jurisdiction
  const owner = meta.data?.jurisdictions.find((j) => j.code === ownerCode)?.label ?? ownerCode

  const matches = bestFirst(item.row)

  const blocked = !canReview || pending || waiting
  const judge = (decision: "accept" | "reject") => {
    if (blocked) return
    decide(link.id!, decision, relationship, () => onDecided(decision === "accept" ? answered(relationship) : REJECTED))
  }
  useShortcut("1,2,3,4,5", (key) => setPicked(RELATIONSHIPS[Number(key) - 1]), !waiting && canReview)
  useShortcut("c", () => judge("accept"))
  useShortcut("r", () => judge("reject"))

  return (
    <Desk
      action={
        <ActionCard
          aria-label="Decision"
          aside={matches.length > 1 && `Match ${matches.findIndex((m) => m.link.id === link.id) + 1} of ${matches.length} for this promise`}
          question={
            <>
              <span className="flex items-center gap-1">
                <h2 id="desk-question" className="font-[600]">How does it relate?</h2>
                <InfoTip about="What each answer means"><RelationshipHelp /></InfoTip>
              </span>
              <span>Match {Math.round(link.score * 100)}%</span>
              {link.review_status !== "unreviewed" && <span>{link.review_status === "accepted" ? `Confirmed as: ${ANSWERS[link.relationship ?? link.suggested_relationship].label}` : "Rejected"}</span>}
            </>
          }
          buttons={
            <>
              <Button size="lg" title="Confirm match (c)" aria-keyshortcuts="c" disabled={blocked} onClick={() => judge("accept")}>
                <CheckIcon strokeWidth={2.6} />
                Confirm
                <Key>C</Key>
              </Button>
              <Button size="lg" variant="secondary" title="Reject (r)" aria-keyshortcuts="r" disabled={blocked} onClick={() => judge("reject")}>
                <XIcon strokeWidth={2.4} />
                Reject
                <Key>R</Key>
              </Button>
            </>
          }
        >
          {/* there from the start, so nothing moves when the quote arrives */}
          <RelationshipChoice keys value={relationship} onChange={setPicked} suggested={link.suggested_relationship} labelledBy="desk-question" disabled={waiting || !canReview} />
        </ActionCard>
      }
    >
      <PromiseHalf
        row={item.row}
        mention={mention}
        pdfUrl={pdfUrl}
        quote={rowQuote(item.row, mention)}
        chips={owner && <Chip><Building2Icon aria-hidden="true" />{owner}</Chip>}
        pictured
      />
      <SourceHalf row={item.row} view={view} waiting={waiting} onOpenMatch={onOpenMatch} />
    </Desk>
  )
}
