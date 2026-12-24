import type { CSSProperties } from "react"
import { motion } from "motion/react"

import { useMeta } from "@/api/hooks"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { GLIDE } from "@/lib/motion"
import { topicLook } from "@/lib/topics"

const ROUND = 22 // pixels: half of the tallest
const PILL = { borderTopLeftRadius: ROUND, borderTopRightRadius: ROUND, borderBottomLeftRadius: ROUND, borderBottomRightRadius: ROUND }

type Props = { value: string | null; onChange: (code: string | null) => void }

/** The topics to narrow the list to. Pressing the one that is on lets it go again. */
export function TopicTabs({ value, onChange }: Props) {
  const topics = useMeta().data?.topics ?? []
  return (
    <motion.div initial={value ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }}>
      <ToggleGroup
        aria-label="Topic"
        value={value ? [value] : []}
        onValueChange={([code]) => onChange(code ?? null)}
        className="mt-4 w-full flex-wrap justify-center gap-1.5 narrow:-mx-3.5 narrow:mt-3 narrow:scrollbar-none narrow:w-auto narrow:flex-nowrap narrow:justify-start narrow:overflow-x-auto narrow:px-3.5 narrow:py-0.75"
      >
        {topics.map(({ code, label }) => {
          const { icon: Icon, color } = topicLook(code)
          return (
            <ToggleGroupItem
              key={code}
              value={code}
              style={{ "--note": color } as CSSProperties}
              className="relative isolate h-9.5 gap-1.75 light rounded-full bg-[color-mix(in_srgb,var(--note),#fff_45%)] px-3.25 text-[0.9062rem] font-[570] text-ink shadow-[0_0_0_1px_#0000000d] hover:bg-(--note) hover:text-ink aria-pressed:text-ink aria-pressed:shadow-[0_0_0_1.5px_var(--ink)] dark:brightness-90 pointer-coarse:h-11 narrow:h-11"
            >
              {value === code && <motion.i layoutId={`topic ${code}`} layoutDependency="list" transition={GLIDE} style={PILL} className="absolute inset-0 -z-1 bg-(--note)" />}
              <Icon strokeWidth={2.2} aria-hidden="true" />
              {label}
            </ToggleGroupItem>
          )
        })}
      </ToggleGroup>
    </motion.div>
  )
}
