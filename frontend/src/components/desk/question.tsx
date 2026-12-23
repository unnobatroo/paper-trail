import type { ReactNode } from "react"
import { motion, useReducedMotion } from "motion/react"
import { ArrowRightIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { Highlight } from "@/components/site/highlight"
import { Mascot } from "@/components/site/mascot"
import { SearchBar } from "@/components/site/search-bar"
import { SiteLink } from "@/components/site/site-link"
import { Button } from "@/components/ui/button"
import { PROMISES } from "@/lib/address"

const SETTLE = { type: "spring", stiffness: 260, damping: 24, mass: 0.9 } as const

type Props = {
  text: string
  onText: (text: string) => void
  onSearch: () => void
  /** How many promises there are; undefined while that isn't known. */
  total: number | undefined
}

/** What the site is about, and the way in: the question in the middle of the desk. */
export function Question({ text, onText, onSearch, total }: Props) {
  const still = useReducedMotion()
  const place = useMeta().data?.deployment || "the city"
  return (
    <div className="pointer-events-none absolute top-1/2 left-1/2 z-3 grid w-[min(41.25rem,100vw-2rem)] -translate-x-1/2 -translate-y-[52%] justify-items-center text-center *:pointer-events-auto narrow:top-[44%]">
      <motion.div className="mb-5.5 narrow:mb-3.5" initial={still ? false : { y: 90 }} animate={{ y: 0 }} transition={{ ...SETTLE, delay: 0.35 }}>
        <Mascot size={104} className="narrow:h-auto narrow:w-19" />
      </motion.div>
      <h1 tabIndex={-1} className="text-[clamp(2.625rem,5.6vw,5rem)] leading-[0.98] font-[660] tracking-[-0.06em] outline-none narrow:text-[clamp(2.375rem,11.2vw,3.75rem)]">
        <Rising order={0}>Did the city keep</Rising>{" "}
        <Rising order={1}>
          its{" "}
          <Highlight delay={800}>promises?</Highlight>
        </Rising>
      </h1>
      <p className="mt-5.5 mb-7 max-w-[30em] text-[1.188rem] leading-[1.42] text-balance text-foreground/80 narrow:mt-4 narrow:mb-5 narrow:text-[1.062rem]">
        Look up what {place} promised for the climate, read it in the city’s own words, and see what happened next.
      </p>
      <SearchBar value={text} onChange={onText} onSubmit={onSearch}>
        <Button type="submit" size="pill" className="narrow:size-11 narrow:px-0">
          <span className="narrow:sr-only">Look it up</span>
          <ArrowRightIcon strokeWidth={2.4} aria-hidden="true" />
        </Button>
      </SearchBar>
      <SiteLink to={PROMISES} className="mt-4.5 inline-flex items-center text-base text-muted-foreground underline decoration-current/30 underline-offset-4 hover:text-foreground pointer-coarse:mt-1 pointer-coarse:min-h-11">
        or read all{total === undefined ? " the promises" : ` ${total}`}
      </SiteLink>
    </div>
  )
}

/** A line of the headline, coming up into its place. */
function Rising({ order, children }: { order: number; children: ReactNode }) {
  const still = useReducedMotion()
  return (
    <motion.span className="relative block whitespace-nowrap first:z-1" initial={still ? false : { opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SETTLE, delay: 0.1 + order * 0.07 }}>
      {children}
    </motion.span>
  )
}
