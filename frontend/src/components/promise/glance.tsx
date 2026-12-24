import type { ReactNode } from "react"
import { Building2Icon, ClipboardListIcon, TargetIcon, UserCheckIcon, UsersIcon, WalletIcon } from "lucide-react"

import type { TrailRow } from "@/api/client"
import { useMeta } from "@/api/hooks"
import { SourceText } from "@/components/bilingual"
import { Fact, Facts } from "@/components/facts"
import { Card, CardTitle } from "@/components/ui/card"
import { BUDGET_LABEL, goal } from "@/lib/labels"
import { cleanTitle } from "@/lib/rows"

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

type Props = {
  t: TrailRow
  /** A person confirmed what its result rests on. */
  checked: boolean
  /** Say which commitment it is about: only where one row holds several. */
  named?: boolean
  /** What to show for whose job it is instead of its name: the review corrects it here. */
  ownerField?: ReactNode
}

/** What is known about a promise, one fact a line. */
export function GlanceFacts({ t, checked, named = false, ownerField }: Props) {
  const meta = useMeta()
  const c = t.commitment
  const owner = meta.data?.jurisdictions.find((j) => j.code === c.asset_owner_jurisdiction)?.label ?? c.asset_owner_jurisdiction
  const target = goal(c)
  return (
    <>
      {named && <p className="font-semibold"><SourceText>{cleanTitle(c.title, c.code)}</SourceText></p>}
      <Facts>
        <Fact icon={Building2Icon} label="Whose job">{ownerField ?? owner}</Fact>
        {c.responsible_org && <Fact icon={UsersIcon} label="Responsible"><SourceText>{c.responsible_org}</SourceText></Fact>}
        {target !== "–" && <Fact icon={TargetIcon} label="Goal">{target}</Fact>}
        <Fact icon={WalletIcon} label="Money">
          {t.financial_states.length > 0
            ? `${capital(t.financial_states.map((s) => BUDGET_LABEL[s]).join(" → "))} · ${t.financially_executed ? "spending confirmed" : "spending not confirmed"}`
            : "None on record"}
        </Fact>
        {checked && <Fact icon={UserCheckIcon} label="Checked by">A person</Fact>}
      </Facts>
    </>
  )
}

export function Glance({ t, checked, ownerField }: Omit<Props, "named">) {
  return (
    <Card aria-label="At a glance">
      <CardTitle icon={ClipboardListIcon}>At a glance</CardTitle>
      <GlanceFacts t={t} checked={checked} ownerField={ownerField} />
    </Card>
  )
}
