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
import { PageHeading } from "@/components/site/page-heading"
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
    <div className="mx-auto w-full max-w-[67.5rem] px-6 pb-27.5 narrow:px-4.5 narrow:pb-17.5">
      <PageHeading title={<>How it <Highlight>works</Highlight></>} text="Paper Trail copies the promises out of a climate plan, then looks for evidence that something was done.">
        <div aria-hidden="true" className="flex items-end gap-6.5 [--mm:0.95px] *:[img]:drop-shadow-lying narrow:gap-4 narrow:[--mm:0.72px]">
          <Thing name="plant" className="-rotate-12" />
          <Mascot travels size={112} className="mb-4" />
          <Thing name="mug" />
        </div>
      </PageHeading>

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
