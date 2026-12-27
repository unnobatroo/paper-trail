import { useLayoutEffect, useRef, type CSSProperties } from "react"
import { motion } from "motion/react"
import type { LucideIcon } from "lucide-react"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { GLIDE } from "@/lib/motion"
import { cn } from "@/lib/utils"

const ROUND = 22 // pixels: half of the tallest
const PILL = { borderTopLeftRadius: ROUND, borderTopRightRadius: ROUND, borderBottomLeftRadius: ROUND, borderBottomRightRadius: ROUND }

type Choice = {
  code: string
  label: string
  icon: LucideIcon
  color: string
}

type Props = { label: string; choices: Choice[]; picked: string[]; onPick: (codes: string[]) => void; className?: string }

/** What to narrow the list to, one or several. Pressing one that is on lets it go again. */
export function FilterTabs({ label, choices, picked, onPick, className }: Props) {
  const row = useRef<HTMLDivElement>(null)
  // on a phone the row scrolls, and one that is on already can be out of sight; one that is pressed isn't. scrollIntoView would move the page as well
  useLayoutEffect(() => {
    const on = row.current?.querySelector("[aria-pressed=true]")?.getBoundingClientRect()
    const seen = row.current?.getBoundingClientRect()
    if (on && seen && (on.left < seen.left || on.right > seen.right)) row.current!.scrollLeft += on.left + on.width / 2 - seen.left - seen.width / 2
  }, [choices.length])
  return (
    <motion.div initial={picked.length ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.12 } }}>
      <ToggleGroup
        ref={row}
        aria-label={label}
        multiple
        value={picked}
        onValueChange={onPick}
        className={cn("mt-4 w-full flex-wrap justify-center gap-1.5 tight:gap-1 narrow:-mx-3.5 narrow:mt-3 narrow:scrollbar-none narrow:w-auto narrow:flex-nowrap narrow:justify-start narrow:scroll-fade-x narrow:overflow-x-auto narrow:px-3.5 narrow:py-0.75", className)}
      >
        {choices.map(({ code, label: name, icon: Icon, color }) => (
          <ToggleGroupItem
            key={code}
            value={code}
            style={{ "--note": color } as CSSProperties}
            className="relative isolate h-9.5 gap-1.75 tight:px-2.5 tight:text-sm light rounded-full bg-[color-mix(in_srgb,var(--note),#fff_45%)] px-3.25 text-base font-semibold text-ink shadow-[0_0_0_1px_#0000000d] hover:bg-(--note) hover:text-ink aria-pressed:text-ink aria-pressed:shadow-[0_0_0_1.5px_var(--ink)] dark:brightness-90 pointer-coarse:h-11 narrow:h-11"
          >
            {/* a topic's comes from its note on the desk */}
            {picked.includes(code) && <motion.i layoutId={`${label.toLowerCase()} ${code}`} layoutDependency="list" transition={GLIDE} style={PILL} className="absolute inset-0 -z-1 bg-(--note)" />}
            <Icon strokeWidth={2.2} aria-hidden="true" />
            {name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </motion.div>
  )
}
