import { Radio } from "@base-ui/react/radio"
import { motion } from "motion/react"
import { FilesIcon, ScaleIcon, ShapesIcon, type LucideIcon } from "lucide-react"

import { RadioGroup } from "@/components/ui/radio-group"
import type { Arrangement } from "@/lib/wall/arrange"

const CHOICES: { key: Arrangement; label: string; icon: LucideIcon }[] = [
  { key: "pages", label: "Pages", icon: FilesIcon },
  { key: "topics", label: "Topics", icon: ShapesIcon },
  { key: "results", label: "Results", icon: ScaleIcon },
]

type Props = { value: Arrangement; onChange: (value: Arrangement) => void; withPages: boolean }

/** How the wall is arranged: one of three, with the marker sliding to the one that is on. */
export function ArrangeSwitch({ value, onChange, withPages }: Props) {
  return (
    <RadioGroup aria-label="Arrange by" value={value} onValueChange={(v) => onChange(v as Arrangement)} className="flex w-auto shrink-0 gap-0 rounded-full bg-white/8 p-1.25">
      {CHOICES.filter((c) => withPages || c.key !== "pages").map(({ key, label, icon: Icon }) => (
        <Radio.Root
          key={key}
          value={key}
          className="relative isolate flex h-11 cursor-pointer items-center gap-2 rounded-full px-4.5 text-base font-[600] outline-offset-2 focus-visible:outline-3 focus-visible:outline-white data-checked:text-ink narrow:px-3.5"
        >
          {value === key && <motion.i layoutId="arrangement" transition={{ type: "spring", stiffness: 520, damping: 40 }} className="absolute inset-0 -z-1 rounded-full bg-mark keep-color" />}
          <Icon className="size-4.25" strokeWidth={2.2} aria-hidden="true" />
          {label}
        </Radio.Root>
      ))}
    </RadioGroup>
  )
}
