import type { ReactNode } from "react"
import { motion, useReducedMotionConfig } from "motion/react"
import { ArrowRightIcon } from "lucide-react"

import { useMeta } from "@/api/hooks"
import { Highlight } from "@/components/site/highlight"
import { Mascot } from "@/components/site/mascot"
import { SearchBar } from "@/components/site/search-bar"
import { SiteLink } from "@/components/site/site-link"
import { Button } from "@/components/ui/button"
import { PROMISES } from "@/lib/address"
import { LAND, NEXT } from "@/lib/motion"

type Props = {
  text: string
  onText: (text: string) => void
  onSearch: () => void
  /** What else narrows the search, inside it. */
  filter: ReactNode
  /** How many promises there are; undefined while that isn't known. */
  total: number | undefined
}

/** What the site is about, and the way in: the question in the middle of the desk. */
export function Question({ text, onText, onSearch, filter, total }: Props) {
  const still = useReducedMotionConfig()
  const place = useMeta().data?.place || "the council"
  return (
    <div className="pointer-events-none absolute top-1/2 left-1/2 z-3 grid w-[min(41.25rem,100%-2rem)] grid-cols-[minmax(0,1fr)] -translate-x-1/2 -translate-y-[52%] justify-items-center text-center *:pointer-events-auto narrow:top-28 narrow:translate-y-0 tiny:relative tiny:top-0 tiny:pt-20 tiny:pb-10">
      <motion.div className="mb-3" initial={still ? false : { y: 50 }} animate={{ y: 0 }} transition={{ ...LAND, delay: 0.3 }}>
        <Mascot travels size={118} className="narrow:w-22" />
      </motion.div>
      <h1 tabIndex={-1} className="text-[clamp(2.5rem,5vw,4.5rem)] leading-[0.98] font-[660] tracking-[-0.06em] outline-none narrow:text-[clamp(1.75rem,9.4vw,3.75rem)]">
        <Rising order={0}>Did the council keep</Rising>{" "}
        <Rising order={1}>
          its{" "}
          <Highlight delay={1000}>promises?</Highlight>
        </Rising>
      </h1>
      <p className="mt-5.5 mb-7 max-w-[30em] text-[1.1875rem] leading-[1.42] text-balance text-foreground/80 narrow:mt-4 narrow:mb-5 narrow:text-[1.0625rem]">
        Look up what {place} promised to do about the climate, read it in the council’s own words and see what came of it.
      </p>
      <SearchBar value={text} onChange={onText} onSubmit={onSearch}>
        {filter}
        <Button type="submit" size="pill" className="narrow:size-11 narrow:px-0">
          <span className="narrow:sr-only">Look it up</span>
          <ArrowRightIcon strokeWidth={2.4} aria-hidden="true" />
        </Button>
      </SearchBar>
      <SiteLink to={PROMISES} className="mt-4 inline-flex min-h-6 items-center text-base text-muted-foreground underline decoration-current/30 underline-offset-4 hover:text-foreground pointer-coarse:mt-1 pointer-coarse:min-h-11">
        or read all{total === undefined ? " the promises" : ` ${total}`}
      </SiteLink>
    </div>
  )
}

/** A line of the headline, coming up into its place. */
function Rising({ order, children }: { order: number; children: ReactNode }) {
  const still = useReducedMotionConfig()
  return (
    <motion.span className="relative block first:z-1" initial={still ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ ...LAND, delay: 0.1 + order * NEXT }}>
      {children}
    </motion.span>
  )
}
