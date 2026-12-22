import { ChartNoAxesColumnIcon } from "lucide-react"

import { Explained, InfoTip } from "@/components/info-tip"
import { Pick } from "@/components/overview-pick"
import { Card, CardTitle } from "@/components/ui/card"
import { VERDICTS, percent, type Overview as Summary, type Verdict } from "@/lib/overview"
import { cn } from "@/lib/utils"

/** The bar's colour per verdict: the signal colours, one lightness in dark mode (index.css, --bar-*). */
const BAR: Record<Verdict, string> = {
  done: "bg-(--bar-green)",
  progress: "bg-(--bar-blue)",
  gap: "bg-(--bar-amber)",
  review: "bg-(--bar-purple)",
  unsearched: "bg-(--bar-grey)",
}

type VerdictsProps = {
  summary: Summary
  /** The verdict the list is narrowed to. */
  only: Verdict | null
  onOnly: (verdict: Verdict | null) => void
}

/** What the record says about the tracked commitments, verdict by verdict. */
export function Verdicts({ summary, only, onOnly }: VerdictsProps) {
  return (
    <Card aria-labelledby="ov-split">
      <CardTitle
        id="ov-split"
        icon={ChartNoAxesColumnIcon}
        aside={<p className="type-secondary">{summary.tracked} tracked</p>}
        info={
          <InfoTip about="What is counted">
            Confirmed commitments with an action to look for.
            {summary.untrackable > 0 && ` ${summary.untrackable} more are left out: goals, indicators and headings, which name no action.`}
          </InfoTip>
        }
      >
        What the sources say
      </CardTitle>
      <Split summary={summary} only={only} onOnly={onOnly} />
    </Card>
  )
}

/**
 * One whole split into its parts: a thin bar, and beside it the list that names each part with
 * its count (the list is the bar's table view; each row narrows the list below to its part).
 */
function Split({ summary, only, onOnly }: VerdictsProps) {
  const parts = VERDICTS.filter((v) => summary.counts[v.key] > 0)
  return (
    <div className="flex flex-col gap-4 rounded-lg" data-tour="split">
      {/* each part answers for itself; its count stands in the list too, so nothing is only on hover */}
      <div role="group" aria-label="What the sources say, as parts of a whole" className="flex gap-0.5">
        {parts.map((p) => (
          <Explained
            key={p.key}
            about={p.label}
            info={`${summary.counts[p.key]} of ${summary.tracked} commitments (${percent(summary.counts[p.key], summary.tracked)}). ${p.hint}.`}
            aria-label={`${p.label}: ${summary.counts[p.key]}`}
            className="group flex h-6 items-center rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            style={{ flexGrow: summary.counts[p.key], flexBasis: 0, minWidth: "1.5rem" }}
          >
            <span className={cn("keep-color h-2 w-full rounded-full ring-foreground/25 transition-shadow group-hover:ring-2 group-aria-expanded:ring-2", BAR[p.key])} />
          </Explained>
        ))}
      </div>
      <ul className="grid gap-1 @2xl:grid-cols-2">
        {VERDICTS.map((v) => {
          const n = summary.counts[v.key]
          const active = only === v.key
          return (
            <li key={v.key}>
              <Pick
                icon={v.icon}
                tone={v.tone}
                label={v.label}
                hint={v.hint}
                disabled={n === 0}
                active={active}
                onPick={() => onOnly(active ? null : v.key)}
              >
                {n} <span className="text-muted-foreground">· {percent(n, summary.tracked)}</span>
              </Pick>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
