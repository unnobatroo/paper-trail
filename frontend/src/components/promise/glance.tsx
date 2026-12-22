import { ActivityIcon, Building2Icon, ClipboardListIcon, TargetIcon, UserCheckIcon, UsersIcon, WalletIcon } from "lucide-react"

import type { TrailRow } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { Fact, Facts } from "@/components/facts"
import { OwnerSelect } from "@/components/review/owner-select"
import { Card, CardTitle } from "@/components/ui/card"
import { BUDGET_LABEL, STATUS_LABEL, goal } from "@/lib/labels"
import { cleanTitle } from "@/lib/rows"

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

type Props = {
  t: TrailRow
  /** Say which commitment it is about: only where one row holds several. */
  named?: boolean
  /** In the review, whose job it is can be corrected here. */
  editable?: boolean
}

/** What is known about a promise, one fact a line. */
export function Glance({ t, named = false, editable = false }: Props) {
  const meta = useMeta()
  const c = t.commitment
  const owner = meta.data?.jurisdictions.find((j) => j.code === c.asset_owner_jurisdiction)?.label ?? c.asset_owner_jurisdiction
  const target = goal(c)
  return (
    <Card aria-label="At a glance">
      <CardTitle icon={ClipboardListIcon}>At a glance</CardTitle>
      {named && <p className="font-semibold"><SourceText>{cleanTitle(c.title, c.code)}</SourceText></p>}
      <Facts>
        <Fact icon={Building2Icon} label="Whose job">{editable ? <OwnerSelect commitment={c} /> : owner}</Fact>
        {c.responsible_org && <Fact icon={UsersIcon} label="Responsible"><SourceText>{c.responsible_org}</SourceText></Fact>}
        {target !== "–" && <Fact icon={TargetIcon} label="Goal">{target}</Fact>}
        {t.status !== "unknown" && <Fact icon={ActivityIcon} label="Latest status">{capital(STATUS_LABEL[t.status])}</Fact>}
        <Fact icon={WalletIcon} label="Money">
          {t.financial_states.length > 0
            ? `${capital(t.financial_states.map((s) => BUDGET_LABEL[s]).join(" → "))} · ${t.financially_executed ? "spending confirmed" : "spending not confirmed"}`
            : "None on record"}
        </Fact>
        <Fact icon={UserCheckIcon} label="Checked by">A person</Fact>
      </Facts>
    </Card>
  )
}
