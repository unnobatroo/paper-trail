import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { STAGE_INFO, type Stage } from "@/lib/labels"

type Props = { stage: string; counts: Record<string, number>; onStage: (stage: string) => void }

/** The way a commitment travels; Rejected joins them only once something is rejected. */
const WORK_STAGES: Stage[] = ["confirm", "search", "review", "done"]

/** The steps of the review, each with how much is in it. */
export function StageTabs({ stage, counts, onStage }: Props) {
  const stages = counts.rejected ? [...WORK_STAGES, "rejected" as const] : WORK_STAGES
  return (
    <ToggleGroup
      aria-label="Review stages"
      data-tour="stages"
      value={[stage]}
      // one of them is always on: pressing it again changes nothing
      onValueChange={([to]) => to && onStage(to)}
      className="flex-wrap gap-1.5 rounded-full max-sm:w-full max-sm:flex-nowrap max-sm:gap-1"
    >
      {stages.map((s) => (
        <ToggleGroupItem
          key={s}
          value={s}
          title={STAGE_INFO[s].hint}
          className="group/stage h-11 min-w-0 flex-row-reverse items-baseline gap-1.75 rounded-full bg-card px-4 text-base leading-11 font-medium text-muted-foreground shadow-[0_0_0_1px_var(--border)] hover:bg-soft aria-pressed:bg-foreground aria-pressed:text-background max-sm:flex-1 max-sm:gap-1 max-sm:px-1 max-sm:text-xs max-sm:leading-11"
        >
          {/* the number is read after the word, and stands before it */}
          {STAGE_INFO[s].tab}{" "}
          <b className="font-[680] text-foreground group-aria-pressed/stage:text-mark dark:group-aria-pressed/stage:text-background">{counts[s] ?? 0}</b>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
