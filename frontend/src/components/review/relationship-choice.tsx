import { useId, type CSSProperties } from "react"
import { Radio } from "@base-ui/react/radio"

import { Key } from "@/components/review/action-card"
import { RadioGroup } from "@/components/ui/radio-group"
import { ANSWERS } from "@/lib/answers"
import { RELATIONSHIPS, REL_HELP, REL_LABEL, type Relationship } from "@/lib/labels"
import { cn } from "@/lib/utils"

type Props = {
  /** None until one is picked. */
  value: Relationship | null
  onChange: (value: Relationship) => void
  /** The answers to pick from; all of them unless said otherwise. */
  answers?: Relationship[]
  /** The keys 1 to 5 pick one here, so each note shows its own. */
  keys?: boolean
  labelledBy: string
  /** Only the names, in even rows: in a small card. White, as one of the colours is that of a yellow note. */
  slim?: boolean
  disabled?: boolean
}

const CHIP = "light flex min-h-10 cursor-pointer items-center gap-2 rounded-lg bg-card pr-2.5 pl-1.5 text-left text-sm text-foreground edged focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring data-checked:shadow-[0_0_0_2.5px_var(--ink)] data-disabled:cursor-default data-disabled:opacity-50 pointer-coarse:min-h-11"
const NOTE = "light cursor-pointer rounded-[2px_2px_16px_2px/2px_2px_5px_2px] note-paper text-left transition-transform duration-200 ease-settle hover:-translate-y-0.75 hover:-rotate-[0.6deg] focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-ring data-checked:-translate-y-1.5 data-checked:-rotate-[1.2deg] data-checked:shadow-[0_0_0_2.5px_var(--ink),0_18px_24px_-12px_#0007] data-disabled:cursor-default data-disabled:opacity-50"

/** How a source relates to the promise: five answers to pick one of, each a note in its own colour. */
export function RelationshipChoice({ value, onChange, answers = RELATIONSHIPS, keys = false, labelledBy, slim = false, disabled }: Props) {
  const id = useId()
  return (
    <RadioGroup
      disabled={disabled}
      value={value}
      onValueChange={(v) => onChange(v as Relationship)}
      aria-labelledby={labelledBy}
      className={slim ? "grid-cols-[repeat(3,auto)] gap-2 whitespace-nowrap narrow:grid-cols-2" : "auto-cols-fr grid-flow-col gap-2.5 @max-[44rem]:-mx-3.5 @max-[44rem]:w-auto @max-[44rem]:auto-cols-[minmax(8.25rem,1fr)] @max-[44rem]:grid-flow-col @max-[44rem]:grid-cols-none @max-[44rem]:scrollbar-none @max-[44rem]:scroll-fade-x @max-[44rem]:overflow-x-auto @max-[44rem]:px-3.5 @max-[44rem]:-mt-1 @max-[44rem]:-mb-3.5 @max-[44rem]:pt-3 @max-[44rem]:pb-5"}
    >
      {answers.map((r, i) => {
        const { label, help, icon: Icon, color } = ANSWERS[r]
        return (
          <Radio.Root
            key={r}
            value={r}
            aria-labelledby={`${id}-${r}`}
            aria-describedby={slim ? undefined : `${id}-${r}-help`}
            style={{ "--note": color } as CSSProperties}
            className={slim ? CHIP : cn(NOTE, "grid min-h-16 grid-cols-[1fr_auto] content-center items-center gap-x-1 gap-y-1.5 px-3 py-2.5 @max-5xl:px-2.5")}
          >
            {slim ? <><span className="grid size-7 shrink-0 place-items-center rounded-md bg-(--note)"><Icon className="size-4" strokeWidth={2.2} aria-hidden="true" /></span><b id={`${id}-${r}`} className="font-bold tracking-[-0.03em]">{label}</b></> : (
              <>
                {/* in a narrow note the icon and the key share the first line, and the title has the next one */}
                <span className="col-span-full flex items-center gap-1.75 leading-tight @max-5xl:contents">
                  <Icon className="size-4.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
                  <b id={`${id}-${r}`} className="font-bold tracking-[-0.03em] @max-5xl:order-1 @max-5xl:col-span-full @max-5xl:text-sm @max-5xl:leading-tight">{label}</b>
                </span>
                <small id={`${id}-${r}-help`} className="text-xs leading-tight @max-5xl:hidden">{help}</small>
              </>
            )}
            {keys && <Key>{String(i + 1)}</Key>}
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
