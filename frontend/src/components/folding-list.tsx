import { useEffect, useState, type CSSProperties, type ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion"
import { uncover } from "@/lib/hold-in-place"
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
            value={keys.filter((key) => !folded.includes(key))}
      onValueChange={(open) => setFolded(keys.filter((key) => !open.includes(key)))}
    >
      {groups.map(({ key, label, icon: Icon, color, count, children }) => (
        <AccordionItem key={key} value={key} // no box of its own: all the headers stay at the top of the one list, and the next lies down on the last
          className="contents not-first:*:[i]:mt-3.5 *:[h2]:sticky *:[h2]:top-(--under) *:[h2]:z-1">
          {/* the shadow of the header while it lies down on the last one. it stays at the header's own place, so it is gone once that is out of sight */}
          <i aria-hidden="true" className="lands pointer-events-none z-1 -mb-10 h-10 shrink-0 rounded-pill pointer-coarse:-mb-11 pointer-coarse:h-11" />
          <AccordionTrigger
            heading="h2"
            onFocus={(e) => e.currentTarget.matches(":focus-visible") && uncover(e.currentTarget)}
            style={{ "--note": color } as CSSProperties}
            // solid, with its edge inside: it covers the header under it to the last pixel
            className={cn(
              "h-10 items-center gap-2.25 rounded-pill px-4 py-0 text-base font-semibold hover:no-underline pointer-coarse:h-11 **:data-[slot=accordion-trigger-icon]:ml-0 **:data-[slot=accordion-trigger-icon]:text-current not-focus-visible:shadow-[inset_0_0_0_1px_#0000000d]", color ? "light bg-[color-mix(in_oklab,var(--note)_72%,#fff)] text-ink" : "bg-[color-mix(in_oklab,var(--soft-strong)_55%,var(--card))]",
            )}
          >
            <Icon className="size-4.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">{label}</span>
            <span className="text-sm font-semibold tabular-nums">{count}</span>
          </AccordionTrigger>
          <AccordionContent className="pt-0.5 pb-0 [&_a]:no-underline">
            {/* as wide as its shadows, which the mask would cut */}
            <div style={{ "--note": color } as CSSProperties} className="under-header -mx-2 px-2 pt-1 pb-2">{children}</div>
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
