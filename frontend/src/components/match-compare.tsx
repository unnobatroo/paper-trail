import { useEffect, useId, useState } from "react"
import { CheckIcon, ExternalLinkIcon, FileTextIcon, GlobeIcon, InfoIcon, XIcon } from "lucide-react"

import type { Schemas } from "@/api/client"
import { useLinkDetail } from "@/api/hooks"
import { NoteCard, SourceText } from "@/components/bilingual"
import { BudgetLine, EvidenceWarnings } from "@/components/evidence-bits"
import { InfoTip } from "@/components/info-tip"
import { Receipt } from "@/components/receipt"
import type { ReviewItem } from "@/components/review-queue"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Field, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Skeleton } from "@/components/ui/skeleton"
import { useMatchDecision } from "@/hooks/use-match-decision"
import { useCanReview } from "@/lib/can-review"
import { FLAG_HELP, FLAG_LABEL, REL_HELP, REL_LABEL, REL_TONE, STATUS_SENTENCE, evidenceKind } from "@/lib/labels"
import { TONE_INK } from "@/components/tone-badge"
import { rowCleanTitle, rowQuote, shown } from "@/lib/rows"
import { isShortcut } from "@/lib/shortcuts"
import { cn } from "@/lib/utils"

type Relationship = Schemas["RelationshipType"]
const RELATIONSHIPS = Object.keys(REL_LABEL) as Relationship[]

/** What opens near the bottom of the pane must not stay behind the decision bar. */
const bringIntoView = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: "nearest" })

type Props = {
  item: ReviewItem
  /** Called once the match is decided, so the queue can move on. */
  onDecided?: () => void
}

/**
 * One match, judged by comparison: what the strategy promised beside what the source says, then
 * how the two relate. c confirms, r rejects, 1 to 5 pick the relationship.
 */
export function MatchCompare({ item, onDecided }: Props) {
  const detail = useLinkDetail(item.match.link.id!)
  const lv = detail.data ?? item.match
  const link = lv.link
  const ev = lv.evidence
  const quote = ev?.status_excerpt || ev?.snippet
  // the quote comes with the detail; nobody should judge a match before it is there, and what
  // stands below it would be pushed away by it
  const waiting = detail.isPending && !quote
  const canReview = useCanReview()
  const { decide, pending } = useMatchDecision()
  const [relationship, setRelationship] = useState<Relationship>(link.suggested_relationship)
  const [why, setWhy] = useState(false)
  const helpId = useId()
  // a row can hold several mentions; this match was found for one commitment, made from one of them
  const commitment = item.row.commitments.find((m) => m.id === link.commitment_id)
  const mention = item.row.group.find((c) => c.id === commitment?.candidate_id) ?? shown(item.row)
  const promised = rowCleanTitle(item.row, mention)
  const quoted = rowQuote(item.row, mention)

  const judge = (decision: "accept" | "reject") => canReview && decide(link.id!, decision, relationship, onDecided)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (waiting || !isShortcut(e)) return
      const n = Number(e.key)
      if (n >= 1 && n <= RELATIONSHIPS.length) setRelationship(RELATIONSHIPS[n - 1])
      else if (e.key === "c") judge("accept")
      else if (e.key === "r") judge("reject")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return (
    // sized by its own pane (a container query), not by the window: the pane is resizable
    <div className="@container flex min-h-full flex-col gap-5 p-5 pb-0">
      <div className="grid gap-3 @3xl:grid-cols-2">
        <Card aria-labelledby="promised" className="gap-2">
          <h2 id="promised" data-detail-title tabIndex={-1} className="type-label flex items-center gap-1.5 outline-none">
            <FileTextIcon className="size-3.5" aria-hidden="true" />
            The strategy promised · p. {mention.source_page}
          </h2>
          <p className="type-title"><SourceText>{promised}</SourceText></p>
          {quoted && <Receipt>{quoted}</Receipt>}
        </Card>

        <Card aria-labelledby="source" className="gap-2">
          <h2 id="source" className="type-label flex items-center gap-1.5">
            <GlobeIcon className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0">The source says · {[ev?.publisher, ev?.published_on, ev && evidenceKind(ev.url, ev.title)].filter(Boolean).join(" · ")}</span>
          </h2>
          {ev && (
            <a href={ev.url} target="_blank" rel="noreferrer" className="type-title inline-flex items-start gap-1.5 underline-offset-4 hover:underline">
              {ev.title ? <SourceText>{ev.title}</SourceText> : ev.url}
              <ExternalLinkIcon className="mt-1.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {ev && <p className="type-secondary">{STATUS_SENTENCE[ev.status_hint]}</p>}
          {quote && <Receipt>{quote}</Receipt>}
          {waiting && <Skeleton role="status" aria-label="Loading the quote" className="h-32 rounded-xl" />}
          {ev && <EvidenceWarnings ev={ev} />}
        </Card>
      </div>

      {!waiting && <Card>
        <FieldSet>
          <FieldLegend variant="label" className="flex w-full items-baseline justify-between gap-2">
            How does it relate?
            <span className="type-label">Match {Math.round(link.score * 100)}%</span>
          </FieldLegend>
          {/* five exclusive choices, all visible, one per line so they scan top to bottom */}
          <RadioGroup value={relationship} onValueChange={(v) => setRelationship(v as Relationship)} className="gap-1.5">
            {RELATIONSHIPS.map((value, i) => (
              <FieldLabel key={value} className="cursor-pointer">
                <Field orientation="horizontal">
                  {/* the button itself carries the colour of the choice, as in the list */}
                  <RadioGroupItem
                    value={value}
                    aria-describedby={`${helpId}-${value}`}
                    className={cn("border-2 border-current! data-checked:bg-current!", TONE_INK[REL_TONE[value] ?? "grey"])}
                  />
                  <FieldTitle>
                    {REL_LABEL[value]}
                    {value === link.suggested_relationship && <Badge variant="outline">Suggested</Badge>}
                  </FieldTitle>
                  <span id={`${helpId}-${value}`} className="sr-only">{REL_HELP[value]}</span>
                  <InfoTip about={REL_LABEL[value]}>{REL_HELP[value]}</InfoTip>
                  <kbd aria-hidden="true" className="type-label w-6 rounded-md border text-center @max-sm:hidden pointer-coarse:hidden">{i + 1}</kbd>
                </Field>
              </FieldLabel>
            ))}
          </RadioGroup>
        </FieldSet>
      </Card>}

      {why && !waiting && (
        <Card ref={bringIntoView} aria-label="Why matched" className="gap-2">
          <p className="type-body">{link.reasons.join("; ") || "No matching explanation stored."}</p>
          {ev?.flags.map((flag) => (
            <p key={flag} className="type-body text-destructive">
              {FLAG_LABEL[flag]}: {FLAG_HELP[flag]}
            </p>
          ))}
          {lv.budgets.length > 0 && (
            <>
              <h3 className="type-label">Money mentioned</h3>
              {lv.budgets.slice(0, 4).map((b, i) => (
                <BudgetLine key={i} b={b} />
              ))}
            </>
          )}
        </Card>
      )}

      {!waiting && <NoteCard note={lv.note} />}

      {/* the decision stays in reach however long the quotes are */}
      <div className="sticky bottom-0 z-10 -mx-5 mt-auto flex flex-wrap items-center gap-2 border-t bg-popover px-5 py-3 @max-xs:gap-1.5 @max-xs:px-3">
        <Button variant="success" title="Confirm match (c)" aria-keyshortcuts="c" disabled={!canReview || pending || waiting} onClick={() => judge("accept")}>
          <CheckIcon data-icon="inline-start" />
          Confirm match
        </Button>
        <Button variant="destructive" title="Reject (r)" aria-keyshortcuts="r" disabled={!canReview || pending || waiting} onClick={() => judge("reject")}>
          <XIcon data-icon="inline-start" />
          Reject
        </Button>
        <Button variant="ghost" className="ml-auto" title="Why matched" aria-expanded={why} disabled={waiting} onClick={() => setWhy((v) => !v)}>
          <InfoIcon data-icon="inline-start" />
          <span className="@max-md:sr-only">Why matched</span>
        </Button>
      </div>
    </div>
  )
}
