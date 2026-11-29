import { useEffect, useState } from "react"
import { CheckIcon, ExternalLinkIcon, XIcon } from "lucide-react"

import type { Schemas } from "@/api/client"
import { useLinkDetail } from "@/api/hooks"
import { NoteCard } from "@/components/bilingual"
import { BudgetLine, EvidenceWarnings } from "@/components/evidence-bits"
import { Receipt } from "@/components/receipt"
import type { ReviewItem } from "@/components/review-queue"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { useMatchDecision } from "@/hooks/use-match-decision"
import { useCanReview } from "@/lib/can-review"
import { FLAG_HELP, FLAG_LABEL, REL_HELP, REL_LABEL, REL_TONE, STATUS_SENTENCE, evidenceKind } from "@/lib/labels"
import { ToneDot } from "@/components/tone-badge"
import { cleanTitle, repeatsTitle, shown } from "@/lib/rows"
import { isShortcut } from "@/lib/shortcuts"

type Relationship = Schemas["RelationshipType"]
const RELATIONSHIPS = Object.keys(REL_LABEL) as Relationship[]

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
  const canReview = useCanReview()
  const { decide, pending } = useMatchDecision()
  const [relationship, setRelationship] = useState<Relationship>(link.suggested_relationship)
  const [why, setWhy] = useState(false)
  // a row can hold several mentions; this match was found for one commitment, made from one of them
  const commitment = item.row.commitments.find((m) => m.id === link.commitment_id)
  const mention = item.row.group.find((c) => c.id === commitment?.candidate_id) ?? shown(item.row)

  const judge = (decision: "accept" | "reject") => canReview && decide(link.id!, decision, relationship, onDecided)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isShortcut(e)) return
      const n = Number(e.key)
      if (n >= 1 && n <= RELATIONSHIPS.length) setRelationship(RELATIONSHIPS[n - 1])
      else if (e.key === "c") judge("accept")
      else if (e.key === "r") judge("reject")
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return (
    <div className="flex min-h-full flex-col gap-5 p-5">
      <div className="grid gap-5 2xl:grid-cols-2">
        <section aria-labelledby="promised" className="flex flex-col gap-2">
          <h2 id="promised" className="type-label">The strategy promised · p. {mention.source_page}</h2>
          <p className="type-title">{cleanTitle(item.row.title, mention.code)}</p>
          {mention.source_excerpt && !repeatsTitle(mention.source_excerpt, item.row.title) && <Receipt>{mention.source_excerpt}</Receipt>}
        </section>

        <section aria-labelledby="source" className="flex flex-col gap-2">
          <h2 id="source" className="type-label">
            The source says · {[ev?.publisher, ev?.published_on, ev && evidenceKind(ev.url, ev.title)].filter(Boolean).join(" · ")}
          </h2>
          {ev && (
            <a href={ev.url} target="_blank" rel="noreferrer" className="type-title inline-flex items-start gap-1.5 underline-offset-4 hover:underline">
              {ev.title || ev.url}
              <ExternalLinkIcon className="mt-1.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          )}
          {ev && <p className="type-secondary">{STATUS_SENTENCE[ev.status_hint]}</p>}
          {ev && (ev.status_excerpt || ev.snippet) && <Receipt>{ev.status_excerpt || ev.snippet}</Receipt>}
          {ev && <EvidenceWarnings ev={ev} />}
        </section>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="type-label mb-1">
          How does it relate? <span className="font-normal">Match {Math.round(link.score * 100)}%</span>
        </legend>
        <RadioGroup
          value={relationship}
          onValueChange={(v) => setRelationship(v as Relationship)}
          className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-3"
        >
          {RELATIONSHIPS.map((value, i) => (
            <Label
              key={value}
              className="layer-surface type-body flex cursor-pointer items-center gap-2.5 px-3 py-2 font-normal ring-1 ring-transparent transition-colors hover:bg-accent has-data-checked:bg-raised has-data-checked:ring-brand-line/40"
            >
              <RadioGroupItem value={value} />
              <ToneDot tone={REL_TONE[value] ?? "grey"} />
              <span>
                {REL_LABEL[value]}
                {value === link.suggested_relationship && <span className="type-label ml-1.5">suggested</span>}
              </span>
              <kbd aria-hidden="true" className="type-label ml-auto">{i + 1}</kbd>
            </Label>
          ))}
        </RadioGroup>
        <p className="type-label">{REL_HELP[relationship]}</p>
      </fieldset>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="success" title="Confirm match (c)" aria-keyshortcuts="c" disabled={!canReview || pending} onClick={() => judge("accept")}>
          <CheckIcon data-icon="inline-start" />
          Confirm match
        </Button>
        <Button variant="destructive" title="Reject (r)" aria-keyshortcuts="r" disabled={!canReview || pending} onClick={() => judge("reject")}>
          <XIcon data-icon="inline-start" />
          Reject
        </Button>
        <Button variant="ghost" className="ml-auto" aria-expanded={why} onClick={() => setWhy((v) => !v)}>
          Why matched
        </Button>
      </div>

      {why && (
        <div className="layer-surface flex flex-col gap-2 p-3">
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
        </div>
      )}

      <NoteCard note={lv.note} />
    </div>
  )
}
