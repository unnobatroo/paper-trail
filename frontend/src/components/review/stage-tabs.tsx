import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { STAGE_INFO, type Stage } from "@/lib/labels"

type Props = { stage: string; counts: Record<string, number>; onStage: (stage: string) => void }

/** The way a commitment travels; Rejected joins them only once something is rejected. */
const WORK_STAGES: Stage[] = ["confirm", "search", "review", "done"]

/** The steps of the review, each with how much is in it. */
export function StageTabs({ stage, counts, onStage }: Props) {
  const stages = counts.rejected ? [...WORK_STAGES, "rejected" as const] : WORK_STAGES
  return (
    <Tabs value={stage} onValueChange={(v) => onStage(String(v))} data-tour="stages" className="rounded-xl">
      <TabsList aria-label="Review stages" className="flex h-auto! w-full gap-1 bg-transparent p-0">
        {stages.map((s) => (
          // the number is read after the word, and stands above it
          <TabsTrigger key={s} value={s} title={STAGE_INFO[s].hint} className="group/stage h-auto min-w-0 flex-col-reverse gap-0 px-0.5 py-2 text-xs">
            {STAGE_INFO[s].tab}{" "}
            <span className="text-[1.1875rem] leading-tight font-[680] tracking-tight text-foreground tabular-nums group-data-active/stage:text-primary-foreground">
              {counts[s] ?? 0}
            </span>
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
