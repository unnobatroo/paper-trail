import { useId, type ReactNode } from "react"

import { useMeta } from "@/api/hooks"
import { Mascot } from "@/components/site/mascot"
import { MovementChoice } from "@/components/site/movement-choice"
import { SiteLink } from "@/components/site/site-link"
import { ThemeChoice } from "@/components/site/theme-choice"
import { ABOUT, CHANGED, HOW, PROMISES, REVIEW } from "@/lib/address"
import { cn } from "@/lib/utils"
import { NAMES } from "@/lib/view"

const SOURCE_CODE = "https://github.com/unnobatroo/paper-trail"
const LINK = "flex min-h-8 w-fit items-center text-foreground/80 underline-offset-4 hover:text-foreground hover:underline pointer-coarse:min-h-11"
const ROOMY = "narrow:group-has-data-one-screen/site:hidden"
const NAME = "text-[0.9375rem] leading-none font-[650] text-muted-foreground"

/** The bottom of the public pages: who this is, where to go, and how the site looks. On a phone, a page that fits one screen only gets the first. */
export function SiteFooter() {
  return (
    <footer className="relative z-6 border-t bg-background group-has-data-loading/site:hidden print:hidden">
      <div className="mx-auto grid max-w-[75rem] grid-cols-[1fr_auto_auto_auto] items-start gap-x-16 gap-y-6 px-6 pt-6.5 pb-5 text-base max-lg:gap-x-10 max-[61rem]:grid-cols-[1fr_1fr_auto] max-sm:grid-cols-2 max-sm:gap-x-6 max-sm:px-4.5 max-sm:py-6 narrow:group-has-data-one-screen/site:py-4.5">
        <div className="flex items-center gap-4 max-[61rem]:col-span-full">
          <Mascot size={46} />
          <p className="text-xl leading-[1.2] font-[680] tracking-[-0.04em]">
            Paper Trail
            <small className="mt-1 block text-[0.9375rem] font-medium tracking-[-0.01em] text-muted-foreground">Independent and open source.</small>
          </p>
        </div>
        <Links name="Promises">
          <li><SiteLink to={PROMISES} className={LINK}>{NAMES.list}</SiteLink></li>
          <li><SiteLink to={CHANGED} className={LINK}>{NAMES.changed}</SiteLink></li>
          <li><SiteLink to={REVIEW} className={LINK}>{NAMES.review}</SiteLink></li>
        </Links>
        <Links name="Project">
          <li><SiteLink to={HOW} className={LINK}>{NAMES.how}</SiteLink></li>
          <li><SiteLink to={ABOUT} className={LINK}>{NAMES.about}</SiteLink></li>
          <li><a href={SOURCE_CODE} className={LINK}>Source code</a></li>
        </Links>
        <div className={cn("grid gap-2.5 max-sm:col-span-full", ROOMY)}>
          <h2 className={NAME}>Display</h2>
          <div className="flex flex-wrap gap-2">
            <ThemeChoice />
            <MovementChoice />
          </div>
        </div>
      </div>
    </footer>
  )
}

/** The same in one line, for the review: it fits one screen and has no room below. Where it scrolls it has the whole footer. */
export function SlimFooter() {
  const deployment = useMeta().data?.deployment
  return (
    <>
      <footer className="flex shrink-0 items-center gap-x-5 px-7 pb-1.5 text-sm text-muted-foreground compact:hidden print:hidden">
        <p>Independent and open source.</p>
        {deployment && <p>{deployment}</p>}
        <a href={SOURCE_CODE} className="ml-auto flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">Source code</a>
      </footer>
      <div className="mt-8 hidden compact:block"><SiteFooter /></div>
    </>
  )
}

function Links({ name, children }: { name: string; children: ReactNode }) {
  const id = useId()
  return (
    <nav aria-labelledby={id} className={ROOMY}>
      <h2 id={id} className={cn(NAME, "mb-1")}>{name}</h2>
      <ul>{children}</ul>
    </nav>
  )
}
