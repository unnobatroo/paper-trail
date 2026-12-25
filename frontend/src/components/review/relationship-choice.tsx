import { useId, type CSSProperties } from "react"
import { Radio } from "@base-ui/react/radio"

import { Key } from "@/components/review/action-card"
import { RadioGroup } from "@/components/ui/radio-group"
import { ANSWERS } from "@/lib/answers"
import { RELATIONSHIPS, REL_HELP, REL_LABEL, type Relationship } from "@/lib/labels"

type Props = {
  /** None until one is picked. */
  value: Relationship | null
  onChange: (value: Relationship) => void
  /** The one the search suggests, marked as such. */
  suggested?: Relationship
  /** The answers to pick from; all of them unless said otherwise. */
  answers?: Relationship[]
  /** The keys 1 to 5 pick one here, so each note shows its own. */
  keys?: boolean
  labelledBy: string
  disabled?: boolean
}

/** How a source relates to the promise: five answers to pick one of, each a note in its own colour. */
export function RelationshipChoice({ value, onChange, suggested, answers = RELATIONSHIPS, keys = false, labelledBy, disabled }: Props) {
  const id = useId()
  return (
    <RadioGroup
      disabled={disabled}
      value={value}
      onValueChange={(v) => onChange(v as Relationship)}
      aria-labelledby={labelledBy}
      className="auto-cols-fr grid-flow-col gap-2.5 @max-[44rem]:-mx-3.5 @max-[44rem]:w-auto @max-[44rem]:auto-cols-[minmax(8.25rem,1fr)] @max-[44rem]:grid-flow-col @max-[44rem]:grid-cols-none @max-[44rem]:scrollbar-none @max-[44rem]:overflow-x-auto @max-[44rem]:px-3.5 @max-[44rem]:-mt-1 @max-[44rem]:-mb-3.5 @max-[44rem]:pt-3 @max-[44rem]:pb-5"
    >
      {answers.map((r, i) => {
        const { label, help, icon: Icon, color } = ANSWERS[r]
        return (
          <Radio.Root
            key={r}
            value={r}
            aria-labelledby={`${id}-${r}`}
            aria-describedby={`${id}-${r}-help`}
            style={{ "--note": color } as CSSProperties}
            className="light relative grid min-h-28 cursor-pointer content-between gap-0.5 rounded-[2px_2px_16px_2px/2px_2px_5px_2px] note-paper px-3.5 pt-3.25 pb-3 text-left transition-transform duration-200 ease-settle hover:-translate-y-0.75 hover:-rotate-[0.6deg] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring data-checked:-translate-y-1.5 data-checked:-rotate-[1.2deg] data-checked:shadow-[0_0_0_2.5px_var(--ink),0_18px_24px_-12px_#0007] data-disabled:cursor-default data-disabled:opacity-50 @max-[44rem]:min-h-23 @max-[44rem]:px-3 @max-[44rem]:py-2.5"
          >
            <Icon className="size-5" strokeWidth={2.2} aria-hidden="true" />
            <b id={`${id}-${r}`} className="mt-2 leading-[1.1] font-[660] tracking-[-0.03em]">{label}</b>
            <small id={`${id}-${r}-help`} className="text-xs leading-tight @max-[44rem]:hidden">{r === suggested ? "Suggested. " : ""}{help}</small>
            {keys && <span className="absolute top-3 right-2.5"><Key>{String(i + 1)}</Key></span>}
          </Radio.Root>
        )
      })}
    </RadioGroup>
  )
}

/** What each answer means, for the "i" beside the question. */
export function RelationshipHelp() {
  return (
    <dl className="flex flex-col gap-2">
      {RELATIONSHIPS.map((r) => (
        <div key={r}>
          <dt className="font-semibold first-letter:uppercase">{REL_LABEL[r]}</dt>
          <dd>{REL_HELP[r]}</dd>
        </div>
      ))}
    </dl>
  )
}
