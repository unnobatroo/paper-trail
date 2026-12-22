import { CalendarClockIcon, HistoryIcon, XIcon } from "lucide-react"

import type { WorkspaceRow } from "@/api/client"
import { InfoTip } from "@/components/tips"
import { Pick } from "@/components/overview-pick"
import { Button } from "@/components/ui/button"
import { Card, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { DEADLINES, newSources } from "@/lib/overview"

type DeadlinesProps = {
  rows: WorkspaceRow[]
  due: string | null
  onDue: (key: string | null) => void
}

/** What was promised by a year that is over, or nearly: the API decides which is which. */
export function Deadlines({ rows, due, onDue }: DeadlinesProps) {
  const undated = rows.filter((r) => !r.deadline_year).length
  return (
    <Card aria-labelledby="ov-due">
      <CardTitle
        id="ov-due"
        icon={CalendarClockIcon}
        info={
          <InfoTip about="Where the years come from">
            From the strategy's own wording. When a promise names several years, the last one counts.
            {undated > 0 && ` For ${undated} of ${rows.length}, no year was found.`}
          </InfoTip>
        }
      >
        Deadlines
      </CardTitle>
      <ul className="flex flex-col gap-1">
        {DEADLINES.map((d) => {
          const n = rows.filter((r) => r.deadline === d.key).length
          return (
            <li key={d.key}>
              <Pick icon={d.icon} tone={d.tone} label={d.label} hint={d.hint} disabled={n === 0} active={due === d.key} onPick={() => onDue(due === d.key ? null : d.key)}>
                {n}
              </Pick>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

type ChangesProps = {
  rows: WorkspaceRow[]
  /** A day ("2026-12-01"), or nothing. */
  since: string
  onSince: (day: string | null) => void
}

/** What changed since a reader last looked: the commitments that gained confirmed evidence. */
export function Changes({ rows, since, onSince }: ChangesProps) {
  const gained = since ? rows.map((r) => newSources(r, since)).filter((n) => n > 0) : []
  const sources = gained.reduce((sum, n) => sum + n, 0)
  // confirmed before the date was kept: neither new nor old can be claimed for them
  const undated = rows.flatMap((r) => r.trail.flatMap((t) => t.confirmed_at)).filter((at) => at === null).length
  return (
    <Card aria-labelledby="ov-since">
      <CardTitle
        id="ov-since"
        icon={HistoryIcon}
        info={
          <InfoTip about="What counts as a change">
            Evidence a person confirmed on or after the day you pick. Sources confirmed before dates were kept are never
            counted.
          </InfoTip>
        }
      >
        What changed since
      </CardTitle>
      <Field>
        <FieldLabel htmlFor="ov-since-day">Evidence confirmed on or after</FieldLabel>
        <div className="flex items-center gap-2">
          <Input id="ov-since-day" type="date" data-empty={since ? undefined : ""} className="max-w-44" value={since} onChange={(e) => onSince(e.target.value || null)} />
          {since && (
            <Button size="sm" variant="ghost" onClick={() => onSince(null)}>
              <XIcon data-icon="inline-start" />
              Clear
            </Button>
          )}
        </div>
        <FieldDescription>
          {!since
            ? "No day picked"
            : gained.length === 0
              ? "No commitment gained evidence since then."
              : `${gained.length} ${gained.length === 1 ? "commitment" : "commitments"} gained ${sources} confirmed ${sources === 1 ? "source" : "sources"}.`}
        </FieldDescription>
      </Field>
      {since && undated > 0 && (
        <p className="text-muted-foreground">
          {undated} more {undated === 1 ? "source has" : "sources have"} no confirmation date
        </p>
      )}
    </Card>
  )
}
