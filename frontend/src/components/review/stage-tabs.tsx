import { CircleCheckIcon, CircleXIcon, LayoutListIcon, ListChecksIcon, MailIcon, ScaleIcon, SearchIcon, type LucideIcon } from "lucide-react"

import { Switch } from "@/components/site/switch"
import type { Inbox } from "@/hooks/use-inbox"
import { NAMES } from "@/lib/view"
import { STAGE_INFO, type Stage } from "@/lib/labels"

type Props = { stage: string; counts: Record<string, number>; inbox: Pick<Inbox, "shown" | "count">; onStage: (stage: string) => void }

/** The way a commitment travels; Rejected joins them only once something is rejected. */
const WORK_STAGES: Stage[] = ["confirm", "search", "review", "done"]

const ICONS: Record<Stage, LucideIcon> = { confirm: ListChecksIcon, search: SearchIcon, review: ScaleIcon, done: CircleCheckIcon, rejected: CircleXIcon }

/** Every promise, and the steps of the review with how much is in each. The same row stands on the public list and over the desk. */
export function StageTabs({ stage, counts, inbox, onStage }: Props) {
  const stages = counts.rejected ? [...WORK_STAGES, "rejected" as const] : WORK_STAGES
  return (
    <div data-tour="stages" className="max-w-full min-w-0 rounded-full">
      <Switch slim label="Review stages" choices={[
        // over the desk the way back to the list stands beside it
        ...(stage === "all" ? [{ key: "all", label: "All", menuIcon: LayoutListIcon, count: counts.all, hint: NAMES.list }] : []),
        ...(inbox.shown ? [{ key: "readers", label: "Readers", icon: MailIcon, count: inbox.count, hint: "What readers sent about the promises" }] : []),
        ...stages.map((s) => ({ key: s, label: STAGE_INFO[s].tab, menuIcon: ICONS[s], count: counts[s] ?? 0, hint: STAGE_INFO[s].hint })),
      ]} value={stage} onChange={onStage} />
    </div>
  )
}
