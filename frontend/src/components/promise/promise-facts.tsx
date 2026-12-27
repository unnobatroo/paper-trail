import type { ReactNode } from "react"
import { Building2Icon, CalendarIcon, CircleDashedIcon, FileTextIcon, UserCheckIcon, UsersIcon, WalletIcon } from "lucide-react"

import type { TrailRow, WorkspaceRow } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { Fact, Facts } from "@/components/fact"
import { PageLink } from "@/components/page-link"
import { goal, sums } from "@/lib/labels"
import { isChecked } from "@/lib/results"
import { cleanTitle, pagesOf } from "@/lib/rows"

/** What the API says is missing, so that it makes sense without a heading. No proof was found: that isn't the same as not done. */
const MISSING: Record<string, string> = {
  "No implementation evidence found yet.": "No proof yet that something was done",
  "Not confirmed as done.": "No proof yet that it’s finished",
  "No confirmed budget found.": "No confirmed budget yet",
}

type Props = {
  row: WorkspaceRow
  trail: TrailRow[]
  /** For links to the other pages it stands on, where nothing else leads there. */
  pdf?: string
  /** What to show for whose job it is instead of its name: the review corrects it here. */
  owner?: ReactNode
}

/** What else is known of a promise, and what isn't yet: a line each, and none for what there is nothing to say about. */
export function PromiseFacts({ row, trail, pdf, owner }: Props) {
  const meta = useMeta()
  const others = pdf ? pagesOf(row).slice(1) : []
  const gaps = [...new Set(trail.flatMap((t) => t.gaps))]
  return (
    <div className="grid gap-1.5">
      {trail.map((t) => {
        const c = t.commitment
        const code = c.asset_owner_jurisdiction
        const target = goal(c)
        return (
          <Facts key={c.id}>
            {trail.length > 1 && <div className="mt-1.5 font-semibold text-foreground first:mt-0"><dt className="sr-only">Promise</dt><dd><SourceText>{cleanTitle(c.title, c.code)}</SourceText></dd></div>}
            <Fact icon={CalendarIcon} label="Deadline">{target === "–" ? "No deadline given" : c.target_value == null && !c.unit ? `By ${target}` : target}</Fact>
            <Fact icon={Building2Icon} label="Whose job">{owner ?? meta.data?.jurisdictions.find((j) => j.code === code)?.label ?? code}</Fact>
            {c.responsible_org && <Fact icon={UsersIcon} label="Responsible"><SourceText>{c.responsible_org}</SourceText></Fact>}
            {sums(t.budgets).map((sum) => <Fact key={sum} icon={WalletIcon} label="Money">{sum}</Fact>)}
          </Facts>
        )
      })}
      <Facts>
        {others.length > 0 && <Fact icon={FileTextIcon} label="In the strategy"><span className="flex flex-wrap gap-x-2.5">Also on {others.map((page) => <PageLink key={page} url={pdf} page={page} lower />)}</span></Fact>}
        {row.verdict && isChecked(row.verdict) && <Fact icon={UserCheckIcon} label="Checked">Checked by a person</Fact>}
        {gaps.map((gap) => <Fact key={gap} missing icon={CircleDashedIcon} label="Missing">{MISSING[gap] ?? gap}</Fact>)}
      </Facts>
    </div>
  )
}
