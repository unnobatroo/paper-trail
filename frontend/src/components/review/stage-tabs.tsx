import { MailIcon } from "lucide-react"

import { Switch } from "@/components/site/switch"
import type { Inbox } from "@/hooks/use-inbox"
import { STAGE_INFO, type Stage } from "@/lib/labels"

type Props = { stage: string; counts: Record<string, number>; inbox: Inbox; onStage: (stage: string) => void }

/** The way a commitment travels; Rejected joins them only once something is rejected. */
const WORK_STAGES: Stage[] = ["confirm", "search", "review", "done"]

/** The steps of the review, each with how much is in it. */
export function StageTabs({ stage, counts, inbox, onStage }: Props) {
  const stages = counts.rejected ? [...WORK_STAGES, "rejected" as const] : WORK_STAGES
  return (
    // over the clip of the sheet below, which reaches up to here
    <div data-tour="stages" className="relative z-5 max-w-full rounded-full">
      <Switch label="Review stages" choices={[
        ...(inbox.shown ? [{ key: "readers", label: "From readers", icon: MailIcon, count: inbox.count, hint: "What readers sent about the promises" }] : []),
        ...stages.map((s) => ({ key: s, label: STAGE_INFO[s].tab, count: counts[s] ?? 0, hint: STAGE_INFO[s].hint })),
      ]} value={stage} onChange={onStage} />
    </div>
  )
}
