import { useEffect, useState, type CSSProperties, type ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { keepPlace, placeOf } from "@/lib/places"
import { cn } from "@/lib/utils"

type Group = {
  key: string
  label: string
  icon: LucideIcon
  /** The paper its header is written on. Without one it is plain. */
  color?: string
  count: ReactNode
  children: ReactNode
}

type Props = {
  label: string
  groups: Group[]
  /** The entry on show beside the list, and its group. */
  openId: number | null
  openKey?: string
  /** The groups that are folded at first. */
  folded?: string[]
}

/** A list in groups, under paper headers that stay in sight and can be folded. */
export function FoldingList({ label, groups, openId, openKey, folded: foldedAtFirst = [] }: Props) {
  const [name] = useState(`${location.pathname.split("/")[1]}: ${label}${foldedAtFirst.length ? ", folded" : ""}`)
  const [folded, setFolded] = useState(() => placeOf<string[]>(name) ?? foldedAtFirst)
  // whoever comes back finds them as they were left
  useEffect(() => keepPlace(name, folded), [name, folded])
  const keys = groups.map((g) => g.key)

  // what is opened with the keyboard is never left in a folded group
  useEffect(() => {
    setFolded((now) => (openKey && now.includes(openKey) ? now.filter((key) => key !== openKey) : now))
  }, [openId, openKey])

  return (
    <Accordion
      multiple
      data-sticky-heads=""
      aria-label={label}
      className="gap-3.5"
      value={keys.filter((key) => !folded.includes(key))}
      onValueChange={(open) => setFolded(keys.filter((key) => !open.includes(key)))}
    >
      {groups.map(({ key, label, icon: Icon, color, count, children }) => (
        <AccordionItem key={key} value={key} className="border-none *:[h2]:sticky *:[h2]:top-0 *:[h2]:z-1">
          <AccordionTrigger
            heading="h2"
            style={{ "--note": color } as CSSProperties}
            // solid: the rows go away under it, and the desk's dots don't show in it
            className={cn(
              "h-10 items-center gap-2.25 rounded-pill px-4 py-0 text-base font-semibold hover:no-underline pointer-coarse:h-11 **:data-[slot=accordion-trigger-icon]:ml-0 **:data-[slot=accordion-trigger-icon]:text-current shadow-card", color ? "light bg-[color-mix(in_oklab,var(--note)_72%,#fff)] text-ink" : "bg-[color-mix(in_oklab,var(--soft-strong)_55%,var(--card))]",
            )}
          >
            <Icon className="size-4.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <span className="text-sm font-semibold tabular-nums">{count}</span>
          </AccordionTrigger>
          <AccordionContent className="pt-0.5 pb-0 [&_a]:no-underline">
            {/* as wide as its shadows, which the mask would cut */}
            <div className="under-header -mx-2 px-2 pt-1 pb-2">{children}</div>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
