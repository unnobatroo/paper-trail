import { ArrowRightIcon } from "lucide-react"
import { useOutletContext } from "react-router"

import { useMeta } from "@/api/hooks"
import { Blueprint } from "@/components/how/blueprint"
import { Cabinet } from "@/components/how/cabinet"
import { CaseFile } from "@/components/how/case-file"
import { Labels } from "@/components/how/labels"
import { Limits } from "@/components/how/limits"
import { PromiseGame } from "@/components/how/promise-game"
import { Questions } from "@/components/how/questions"
import { Highlight } from "@/components/site/highlight"
import { Mascot } from "@/components/site/mascot"
import { SiteLink } from "@/components/site/site-link"
import { Thing } from "@/components/site/thing"
import { buttonVariants } from "@/components/ui/button"
import { PROMISES } from "@/lib/address"
import { WRITTEN_FOR, promiseOf, type CityPromise } from "@/lib/promises"
import { cn } from "@/lib/utils"

/** The solar panels: its papers on the board are written out by hand. */
const FOLLOWED = 119

/** How a sentence in a plan becomes something one can check. */
export function HowItWorks() {
  const promises = useOutletContext<CityPromise[]>()
  const written = useMeta().data?.place === WRITTEN_FOR
  const followed = written && promiseOf(promises, FOLLOWED)

  return (
    <div className="mx-auto w-full max-w-[67.5rem] px-6 pt-30 pb-27.5 narrow:px-4.5 narrow:pt-23 narrow:pb-17.5">
      <div className="mb-14 grid justify-items-center gap-4.5 text-center narrow:mb-9.5">
        <div aria-hidden="true" className="flex items-end gap-6.5 [--mm:0.95px] *:[img]:drop-shadow-lying narrow:gap-4 narrow:[--mm:0.72px]">
          <Thing name="plant" className="-rotate-12" />
          <Mascot travels size={112} className="mb-4" />
          <Thing name="mug" />
        </div>
        <h1 tabIndex={-1} className="page-title">How it <Highlight>works</Highlight></h1>
        <p className="max-w-[32em] text-xl leading-[1.4] text-balance text-foreground/80">Paper Trail goes through a council’s climate plan, writes down the promises in it and then looks for evidence that something was done about them.</p>
      </div>

      {followed && <CaseFile promise={followed} />}
      <Blueprint />
      {written && <PromiseGame />}
      {written && <Cabinet promises={promises} />}
      <Labels />
      <Limits />
      <Questions />
      <SiteLink to={PROMISES} className={cn(buttonVariants({ size: "pill" }), "mx-auto flex h-15 w-fit px-7.5 text-[1.1875rem]")}>
        Look up a promise
        <ArrowRightIcon className="size-4.75" strokeWidth={2.4} aria-hidden="true" />
      </SiteLink>
    </div>
  )
}
