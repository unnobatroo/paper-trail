import { useId, type ReactNode } from "react"
import {
  BuildingIcon,
  CircleDashedIcon,
  CircleSlashIcon,
  CoinsIcon,
  FileTextIcon,
  HammerIcon,
  MegaphoneIcon,
  RouteIcon,
  TargetIcon,
  TriangleAlertIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"

import type { Schemas, TrailRow } from "@/api/client"
import { useMeta, useReviewActions } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { BudgetLine, EvidenceWarnings } from "@/components/evidence-bits"
import { Receipt } from "@/components/receipt"
import { SimpleSelect } from "@/components/simple-select"
import { TONE_INK, ToneBadge } from "@/components/tone-badge"
import { Card, CardTitle } from "@/components/ui/card"
import { useCanReview } from "@/lib/can-review"
import {
  BUCKET,
  BUCKET_ORDER,
  BUCKET_TONE,
  BUDGET_LABEL,
  STATUS_LABEL,
  STATUS_TONE,
  day,
  goal,
  type Tone,
} from "@/lib/labels"
import { cn } from "@/lib/utils"

const STEP_ICON: Record<string, LucideIcon> = {
  "Direct evidence": HammerIcon,
  Supporting: FileTextIcon,
  Budget: CoinsIcon,
  "Probably unrelated": CircleSlashIcon,
}

/** One step of the trail: a node on the line, what it is, and what backs it. */
function Step({ title, icon: Icon, tone, children }: { title: string; icon: LucideIcon; tone: Tone; children: ReactNode }) {
  return (
    <li className="relative flex flex-col gap-2 border-l ml-3 pb-5 pl-6 last:border-l-transparent last:pb-0">
      <span aria-hidden="true" className={cn("layer-raised absolute -left-3 flex size-6 items-center justify-center rounded-full", TONE_INK[tone])}>
        <Icon className="size-3.5" />
      </span>
      <h4 className="type-body font-medium">{title}</h4>
      {children}
    </li>
  )
}

/** The list the facts sit in: two facts a line where there is room. */
export function Facts({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <dl className="grid items-center gap-x-4 gap-y-2 @xs:grid-cols-[max-content_minmax(0,1fr)] @xl:grid-cols-[max-content_minmax(0,1fr)_max-content_minmax(0,1fr)]">
        {children}
      </dl>
    </div>
  )
}

/** A label and its value: one line of the facts list. */
export function Fact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <>
      <dt className="type-label flex items-center gap-2">
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        {label}
      </dt>
      <dd className="type-body min-w-0">{children}</dd>
    </>
  )
}

/** What the record says about a commitment, one fact a line. */
export function TrailFacts({ t }: { t: TrailRow }) {
  const target = goal(t.commitment)
  return (
    <>
      {t.status !== "unknown" && (
        <Fact icon={MegaphoneIcon} label="Sources say">
          <ToneBadge tone={STATUS_TONE[t.status] ?? "grey"}>{STATUS_LABEL[t.status]}</ToneBadge>
        </Fact>
      )}
      {target !== "–" && <Fact icon={TargetIcon} label="Goal">{target}</Fact>}
      {t.commitment.responsible_org && <Fact icon={UsersIcon} label="Responsible">{t.commitment.responsible_org}</Fact>}
      {t.financial_states.length > 0 && (
        <Fact icon={CoinsIcon} label="Money">
          {t.financial_states.map((s) => BUDGET_LABEL[s]).join(" → ")} ·{" "}
          {t.financially_executed ? "spending confirmed" : "spending not confirmed"}
        </Fact>
      )}
    </>
  )
}

/** A commitment's paper trail for a reviewer: the facts on record, with the owner to set, then the sources. */
export function TrailDetail({ t }: { t: TrailRow }) {
  const { setJurisdiction } = useReviewActions()
  const meta = useMeta()
  const canReview = useCanReview()
  const com = t.commitment

  // who can own the work here comes from the language profile; an owner it no longer names
  // still shows, under its code
  const owners = (meta.data?.jurisdictions ?? []).map((j) => ({ value: j.code, label: j.label }))
  if (!owners.some((o) => o.value === com.asset_owner_jurisdiction))
    owners.push({ value: com.asset_owner_jurisdiction, label: com.asset_owner_jurisdiction })

  return (
    <div className="flex flex-col gap-5">
      <Card aria-label="On record">
        <Facts>
          <Fact icon={BuildingIcon} label="Asset owner">
            <SimpleSelect
              label="Asset owner"
              disabled={!canReview}
              value={com.asset_owner_jurisdiction}
              onChange={(v) =>
                setJurisdiction.mutate(
                  { id: com.id!, jurisdiction: v },
                  { onSuccess: () => toast.success("Owner updated. The next evidence search covers their sites.") },
                )
              }
              options={owners}
            />
          </Fact>
          <TrailFacts t={t} />
        </Facts>
      </Card>
      <PaperTrail t={t} />
    </div>
  )
}

/** Who published a source and when, and when a person confirmed it. */
function SourceLine({ ev, confirmedAt }: { ev: Schemas["EvidenceItem"]; confirmedAt?: string | null }) {
  const parts = [ev.publisher, ev.published_on && day(ev.published_on), confirmedAt && `confirmed ${day(confirmedAt)}`].filter(Boolean)
  return parts.length > 0 && <p className="type-label">{parts.join(" · ")}</p>
}

type PaperTrailProps = {
  t: TrailRow
  /** Quote each source, for a reader who meets it here and hasn't judged it before. */
  quotes?: boolean
}

/** The sources a person confirmed, grouped by what they show, and what is still missing. */
export function PaperTrail({ t, quotes = false }: PaperTrailProps) {
  const headingId = useId()

  // Evidence and its relationships run in step; a relationship the API hasn't sent counts as supporting.
  const buckets: Record<string, Schemas["EvidenceItem"][]> = Object.fromEntries(BUCKET_ORDER.map((b) => [b, []]))
  const confirmed = new Map(t.evidence.map((ev, i) => [ev.id, t.confirmed_at[i]]))
  t.evidence.forEach((ev, i) => buckets[BUCKET[t.relationships[i] ?? ""] ?? "Supporting"].push(ev))
  const steps = BUCKET_ORDER.filter((name) => buckets[name].length > 0 || (name === "Budget" && t.budgets.length > 0))

  return (
    <>
      <Card aria-labelledby={headingId} className="gap-3">
        <CardTitle id={headingId} icon={RouteIcon}>
          Paper trail <span className="type-num text-muted-foreground">{t.evidence.length}</span>
        </CardTitle>
        {steps.length > 0 || t.findings.length > 0 ? (
          <ol className="flex flex-col">
            {steps.map((name) => (
              <Step key={name} title={name} icon={STEP_ICON[name]} tone={BUCKET_TONE[name]}>
                {!quotes && name === "Direct evidence" && t.status_excerpt && <Receipt>{t.status_excerpt}</Receipt>}
                {buckets[name].map((ev) => (
                  <div key={ev.id} className="flex flex-col gap-1">
                    <a href={ev.url} target="_blank" rel="noreferrer" className="type-body underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
                      {ev.title ? <SourceText>{ev.title}</SourceText> : ev.url}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                    <SourceLine ev={ev} confirmedAt={confirmed.get(ev.id)} />
                    {quotes && ev.snippet && <Receipt>{ev.snippet}</Receipt>}
                    <EvidenceWarnings ev={ev} />
                  </div>
                ))}
                {name === "Budget" && (
                  <>
                    {t.budgets.slice(0, 6).map((b, i) => (
                      <BudgetLine key={i} b={b} />
                    ))}
                    {t.budgets.length > 6 && <p className="type-label">… and {t.budgets.length - 6} more figures in the sources</p>}
                  </>
                )}
              </Step>
            ))}
            {t.findings.length > 0 && (
              <Step title="Audit findings" icon={TriangleAlertIcon} tone="red">
                {t.findings.map((x) => (
                  <p key={x} className="type-body">{x}</p>
                ))}
              </Step>
            )}
          </ol>
        ) : (
          <p className="type-secondary">No sources yet.</p>
        )}
      </Card>

      {t.gaps.length > 0 && (
        <Card aria-label="Still missing" className="gap-2">
          <CardTitle icon={CircleDashedIcon}>Still missing</CardTitle>
          <ul className="flex flex-col gap-1.5">
            {t.gaps.map((x) => (
              <li key={x} className="type-secondary flex items-start gap-2">
                <CircleDashedIcon className="mt-1 size-3.5 shrink-0 text-warning-ink" aria-hidden="true" />
                {x}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  )
}
