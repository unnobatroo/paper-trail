import { useEffect, useState } from "react"
import { Building2Icon, CheckIcon, ScaleIcon, XIcon } from "lucide-react"

import { useLinkDetail, useMeta } from "@/api/hooks"
import { Chip } from "@/components/chip"
import { ActionCard, Key } from "@/components/review/action-card"
import { Desk } from "@/components/review/desk"
import { PromiseCard } from "@/components/review/promise-card"
import { RelationshipChoice, RelationshipHelp } from "@/components/review/relationship-choice"
import { SourceCard } from "@/components/review/source-card"
import { SourcePage } from "@/components/source-page"
import { InfoTip } from "@/components/tips"
import { Button } from "@/components/ui/button"
import { CardTitle } from "@/components/ui/card"
import { useMatchDecision } from "@/hooks/use-match-decision"
import { useCanReview } from "@/lib/can-review"
import { RELATIONSHIPS, type Relationship } from "@/lib/labels"
import { mentionOf, rowQuote, type ReviewItem } from "@/lib/rows"
import { isShortcut } from "@/lib/shortcuts"

type Props = {
  item: ReviewItem
  documents: Record<string, string>
  /** "3 of 254": how far through the matches this one is. */
  position?: string
  onOpenMatch: (linkId: number) => void
  /** Called once the match is decided, so the next one can take its place. */
  onDecided?: () => void
}

/**
 * One match, judged by comparison: what the strategy promised beside what the source says, then
 * how the two relate. c confirms, r rejects, 1 to 5 pick the relationship.
 */
export function MatchDesk({ item, documents, position, onOpenMatch, onDecided }: Props) {
  const detail = useLinkDetail(item.match.link.id!)
  const view = detail.data ?? item.match
  const { link, evidence } = view
  // the quote comes with the detail; nobody should judge a match before it is there
  const waiting = detail.isPending && !(evidence?.status_excerpt || evidence?.snippet)
  const canReview = useCanReview()
  const meta = useMeta()
  const { decide, pending } = useMatchDecision()
  const [relationship, setRelationship] = useState<Relationship>(link.suggested_relationship)

  const mention = mentionOf(item)
  const pdfUrl = documents[String(mention.document_id)]
  const ownerCode = item.row.commitments.find((c) => c.id === link.commitment_id)?.asset_owner_jurisdiction
  const owner = meta.data?.jurisdictions.find((j) => j.code === ownerCode)?.label ?? ownerCode

  const blocked = !canReview || pending || waiting
  const judge = (decision: "accept" | "reject") => canReview && !waiting && decide(link.id!, decision, relationship, onDecided)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (waiting || !isShortcut(e)) return
      const picked = RELATIONSHIPS[Number(e.key) - 1]
      if (picked) setRelationship(picked)
      else if (e.key === "c") judge("accept")
      else if (e.key === "r") judge("reject")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return (
    <Desk
      action={
        <ActionCard
          aria-label="Decision"
          long
          aside={position}
          buttons={
            <>
              <Button size="lg" variant="success" title="Confirm match (c)" aria-label="Confirm match" aria-keyshortcuts="c" disabled={blocked} onClick={() => judge("accept")}>
                <CheckIcon />
                Confirm
                <Key>c</Key>
              </Button>
              <Button size="lg" variant="destructive" title="Reject (r)" aria-label="Reject" aria-keyshortcuts="r" disabled={blocked} onClick={() => judge("reject")}>
                <XIcon />
                Reject
                <Key>r</Key>
              </Button>
            </>
          }
        >
          <CardTitle
            id="desk-question"
            icon={ScaleIcon}
            info={<InfoTip about="What each answer means"><RelationshipHelp /></InfoTip>}
            aside={<span className="text-sm">Match {Math.round(link.score * 100)}%</span>}
          >
            How does it relate?
          </CardTitle>
          {/* there from the start, so nothing moves when the quote arrives */}
          <RelationshipChoice value={relationship} onChange={setRelationship} suggested={link.suggested_relationship} labelledBy="desk-question" disabled={waiting} />
        </ActionCard>
      }
    >
      <PromiseCard
        row={item.row}
        mention={mention}
        pdfUrl={pdfUrl}
        quote={rowQuote(item.row, mention)}
        chips={owner && <Chip><Building2Icon aria-hidden="true" />{owner}</Chip>}
      >
        <SourcePage key={mention.id} candidateId={mention.id!} pdfUrl={pdfUrl} page={mention.source_page} />
      </PromiseCard>
      <SourceCard row={item.row} view={view} waiting={waiting} onOpenMatch={onOpenMatch} />
    </Desk>
  )
}
