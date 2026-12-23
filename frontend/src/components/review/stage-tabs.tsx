import { Switch } from "@/components/site/switch"
import { STAGE_INFO, type Stage } from "@/lib/labels"

type Props = { stage: string; counts: Record<string, number>; onStage: (stage: string) => void }

/** The way a commitment travels; Rejected joins them only once something is rejected. */
const WORK_STAGES: Stage[] = ["confirm", "search", "review", "done"]

/** The steps of the review, each with how much is in it. */
export function StageTabs({ stage, counts, onStage }: Props) {
  const stages = counts.rejected ? [...WORK_STAGES, "rejected" as const] : WORK_STAGES
  return (
    <div data-tour="stages" className="max-w-full rounded-full">
      <Switch label="Review stages" choices={stages.map((s) => ({ key: s, label: STAGE_INFO[s].tab, count: counts[s] ?? 0, hint: STAGE_INFO[s].hint }))} value={stage as Stage} onChange={onStage} />
    </div>
  )
}
