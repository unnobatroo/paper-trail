import { useContext, useState } from "react"
import { AnimatePresence, motion } from "motion/react"
import { ArrowLeftIcon, RotateCcwIcon, SearchIcon } from "lucide-react"

import { Highlight } from "@/components/site/highlight"
import { Mascot } from "@/components/site/mascot"
import { SiteLink } from "@/components/site/site-link"
import { Button, buttonVariants } from "@/components/ui/button"
import { HOME } from "@/lib/address"
import { LAND, LIFT, NEXT, TOSS } from "@/lib/motion"
import { pageImage } from "@/lib/pages"
import { StrategyMapContext } from "@/lib/strategy-map"
import { cn } from "@/lib/utils"

/** The pages on the pile, the top one first: ones that are nice to come across. */
const PILE = [172, 171, 35, 29]
const TILTS = [-3, 4, -1.5, 2.5]

type Props = {
  /** The plan's pages are still on their way. */
  coming?: boolean
}

/** There is no such page: the visitor can look for it in a pile of pages from the plan, and it isn't there either. */
export function Lost({ coming = false }: Props) {
  const map = useContext(StrategyMapContext)
  const pile = map ? PILE.filter((page) => page <= map.pages) : []
  const [thrown, setThrown] = useState(0)
  const top = pile[thrown] as number | undefined
  // what is said under the pile has its room before the pages come
  const waits = coming && !pile.length
  const page = waits ? PILE[0] : top
  const look = () => setThrown((n) => (n < pile.length ? n + 1 : 0))

  return (
    <div data-one-screen="" className="mx-auto grid w-full max-w-[67.5rem] grid-cols-[1.1fr_1fr] items-center gap-16 px-6 pt-20 pb-8 narrow:grid-cols-1 narrow:content-evenly narrow:gap-7 narrow:px-4.5 narrow:pt-17 tiny:pt-28 narrow:pb-5">
      <div className="narrow:grid narrow:grid-cols-1 narrow:justify-items-center narrow:text-center">
        <h1 tabIndex={-1} className="page-title">There’s no <span className="whitespace-nowrap">page{" "}<span className="ml-1"><Highlight>404</Highlight></span></span></h1>
        <p className="mt-6 mb-8 narrow:mt-3 narrow:mb-4.5 max-w-[27em] text-[1.1875rem] leading-[1.45] text-pretty text-foreground/80">
          {map && `The plan only has ${map.pages}. `}The link you followed may be old, or the promise behind it was taken off the list.
        </p>
        <SiteLink to={HOME} className={cn(buttonVariants({ size: "pill" }), "w-fit max-w-full tiny:h-auto tiny:min-h-11 tiny:py-2 tiny:whitespace-normal")}><ArrowLeftIcon aria-hidden="true" />Back to the front page</SiteLink>
      </div>

      <div className="grid items-center justify-items-center gap-10 narrow:gap-7 narrow:[@media(max-height:46rem)_and_(min-width:23.4rem)]:grid-cols-[auto_auto] narrow:[@media(max-height:46rem)_and_(min-width:23.4rem)]:pl-8">
        <div aria-hidden="true" onClick={pile.length ? look : undefined} className="relative w-[clamp(9rem,calc((100dvh-32rem)*0.7),19.5rem)] cursor-pointer @container page-shape narrow:w-[clamp(6.5rem,calc((100dvh-37.5rem)*0.7),15rem)]">
          <div className="absolute inset-0 grid place-items-center rounded-[3px] border-3 border-dashed border-input font-hand text-[26cqw] text-muted-foreground">404</div>
          <AnimatePresence initial={false}>
            {pile.map((page, i) => i >= thrown && (
              <motion.img
                key={page}
                src={pageImage(map!.document_id, page)}
                alt=""
                draggable={false}
                className="absolute inset-0 size-full rounded-[3px] bg-white object-cover shadow-paper brightness-(--paper-light)"
                style={{ zIndex: pile.length - i }}
                initial={{ x: i % 2 ? 360 : -360, y: -30, rotate: i % 2 ? 8 : -8, opacity: 0 }}
                animate={{ x: 0, y: 0, rotate: TILTS[i], opacity: 1, transition: { ...LAND, delay: (pile.length - i) * NEXT } }}
                exit={{ x: i % 2 ? 360 : -360, y: -30, rotate: i % 2 ? 8 : -8, opacity: 0, transition: TOSS }}
                whileHover={i === thrown ? { y: -6, transition: LIFT } : undefined}
              />
            ))}
          </AnimatePresence>
          <Mascot size={106} mood={top ? "search" : "shrug"} className="pointer-events-none absolute! -bottom-9 -left-13 z-10 narrow:-bottom-6 narrow:-left-5 narrow:w-20.5" />
        </div>
        {(waits || pile.length > 0) && (
          <div inert={waits} className={cn("grid justify-items-center gap-3 narrow:gap-2", waits && "invisible")}>
            <p aria-live="polite" className="font-hand text-[1.3125rem] leading-tight">{page ? `This is page ${page}.` : "It’s not under there either."}</p>
            <Button size="pill" variant="secondary" onClick={look}>{page ? <><SearchIcon aria-hidden="true" />Look under it</> : <><RotateCcwIcon aria-hidden="true" />Put them back</>}</Button>
          </div>
        )}
      </div>
    </div>
  )
}
