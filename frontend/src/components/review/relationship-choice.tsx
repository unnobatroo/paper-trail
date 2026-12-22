import { useId } from "react"

import { TONE_TEXT } from "@/components/chip"
import { Key } from "@/components/review/action-card"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { RELATIONSHIPS, REL_HELP, REL_LABEL, REL_TONE, type Relationship } from "@/lib/labels"
import { cn } from "@/lib/utils"

type Props = {
  value: Relationship
  onChange: (value: Relationship) => void
  /** The one the search suggests, marked as such. */
  suggested: Relationship
  labelledBy: string
  disabled?: boolean
}

/** How a source relates to the promise: five exclusive answers, each in its own colour. */
export function RelationshipChoice({ value, onChange, suggested, labelledBy, disabled }: Props) {
  const id = useId()
  return (
    <RadioGroup disabled={disabled} value={value} onValueChange={(v) => onChange(v as Relationship)} aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
      {RELATIONSHIPS.map((r, i) => (
        <label
          key={r}
          className={cn(
            "flex min-h-10.5 cursor-pointer items-center gap-1.5 rounded-lg bg-soft py-1 pr-3 pl-2.5 font-[580] hover:bg-soft-strong has-data-checked:shadow-[inset_0_0_0_1.5px_currentColor] pointer-coarse:min-h-11",
            TONE_TEXT[REL_TONE[r] ?? "grey"],
          )}
        >
          <RadioGroupItem value={r} data-tinted="" aria-describedby={`${id}-${r}`} className="border-current! after:hidden" />
          <span className="text-foreground">
            <span className="inline-block first-letter:uppercase">{REL_LABEL[r]}</span>
            {r === suggested && <span className="text-sm font-normal text-muted-foreground"> · suggested</span>}
          </span>
          <span id={`${id}-${r}`} className="sr-only">{REL_HELP[r]}</span>
          <span className="text-muted-foreground"><Key>{String(i + 1)}</Key></span>
        </label>
      ))}
    </RadioGroup>
  )
}

/** What each answer means, for the "i" beside the question. */
export function RelationshipHelp() {
  return (
    <dl className="flex flex-col gap-2">
      {RELATIONSHIPS.map((r) => (
        <div key={r}>
          <dt className={cn("font-semibold first-letter:uppercase", TONE_TEXT[REL_TONE[r] ?? "grey"])}>{REL_LABEL[r]}</dt>
          <dd>{REL_HELP[r]}</dd>
        </div>
      ))}
    </dl>
  )
}
